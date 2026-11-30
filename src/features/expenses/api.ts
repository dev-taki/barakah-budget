import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Tier } from '@/domain/classify'
import { nextMonthStart } from '@/features/ledger/api'
import { supabase } from '@/lib/supabase'

export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'bank' | 'card'
export const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'bkash', 'nagad', 'bank', 'card']

export type ExpenseDraft = {
  spentOn: string
  name: string
  itemKey: string
  amount: number
  paymentMethod: PaymentMethod
  planItemId: string | null
  tier: Tier
}
export type Expense = ExpenseDraft & { id: string; createdBy: string | null }
export type Transfer = {
  id: string
  direction: 'in' | 'out'
  counterpartName: string | null
  amount: number
  transferredOn: string
}
export type AuthorName = { displayName: string; isMember: boolean }

export const expensesKey = (ledgerId: string, month: string) => ['expenses', ledgerId, month] as const
export const transfersKey = (ledgerId: string, month: string) => ['transfers', ledgerId, month] as const
export const authorNamesKey = (householdId: string) => ['author-names', householdId] as const

const ok = <D>(r: { data: D; error: unknown }): NonNullable<D> => {
  if (r.error) throw r.error
  return r.data as NonNullable<D>
}

export function useExpenses(ledgerId: string, month: string) {
  return useQuery({
    queryKey: expensesKey(ledgerId, month),
    enabled: !!ledgerId && !!month,
    queryFn: async (): Promise<Expense[]> =>
      ok(
        await supabase
          .from('expenses')
          .select('id, spent_on, name, item_key, amount, payment_method, plan_item_id, tier, created_by')
          .eq('ledger_id', ledgerId)
          .gte('spent_on', month)
          .lt('spent_on', nextMonthStart(month))
          .order('spent_on', { ascending: false })
          .order('created_at', { ascending: false }),
      ).map((r) => ({
        id: r.id as string,
        spentOn: r.spent_on as string,
        name: r.name as string,
        itemKey: r.item_key as string,
        amount: Number(r.amount),
        paymentMethod: r.payment_method as PaymentMethod,
        planItemId: (r.plan_item_id as string | null) ?? null,
        tier: r.tier as Tier,
        createdBy: (r.created_by as string | null) ?? null,
      })),
  })
}

/** Who wrote a household entry, departed members included. Only asked for a household ledger. */
export function useAuthorNames(householdId: string | undefined) {
  return useQuery({
    queryKey: authorNamesKey(householdId ?? ''),
    enabled: !!householdId,
    queryFn: async (): Promise<Map<string, AuthorName>> => {
      const rows = ok(await supabase.rpc('household_author_names', { p_household: householdId! }))
      return new Map(
        (rows as { user_id: string; display_name: string; is_member: boolean }[]).map((r) => [
          r.user_id,
          { displayName: r.display_name, isMember: r.is_member },
        ]),
      )
    },
  })
}

export function useAddExpense(ledgerId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    // created_by is filled by the database (auth.uid()) and is immutable, so it is never sent.
    mutationFn: async (d: ExpenseDraft) => {
      ok(
        await supabase
          .from('expenses')
          .insert({
            ledger_id: ledgerId,
            spent_on: d.spentOn,
            name: d.name,
            item_key: d.itemKey,
            amount: d.amount,
            payment_method: d.paymentMethod,
            plan_item_id: d.planItemId,
            tier: d.tier,
          })
          .select('id'),
      )
    },
    // Prefix keys: the expense may be dated in another month than the one on screen.
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['expenses', ledgerId] }),
        queryClient.invalidateQueries({ queryKey: ['ledger-month', ledgerId] }),
      ])
    },
  })
}

export function useTransfers(ledgerId: string, month: string) {
  return useQuery({
    queryKey: transfersKey(ledgerId, month),
    enabled: !!ledgerId && !!month,
    queryFn: async (): Promise<Transfer[]> =>
      ok(
        await supabase
          .from('transfer_view')
          .select('id, direction, counterpart_name, amount, transferred_on')
          .eq('ledger_id', ledgerId)
          .gte('transferred_on', month)
          .lt('transferred_on', nextMonthStart(month))
          .order('transferred_on', { ascending: false }),
      ).map((r) => ({
        id: r.id as string,
        direction: r.direction as 'in' | 'out',
        counterpartName: (r.counterpart_name as string | null) ?? null,
        amount: Number(r.amount),
        transferredOn: r.transferred_on as string,
      })),
  })
}

export type TransferDraft = { fromLedgerId: string; toLedgerId: string; amount: number; transferredOn: string }

/** Transfers are insert-only. Both ledgers' status and lists change, so both are refreshed. */
export function useAddTransfer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (d: TransferDraft) => {
      ok(
        await supabase
          .from('transfers')
          .insert({
            from_ledger_id: d.fromLedgerId,
            to_ledger_id: d.toLedgerId,
            amount: d.amount,
            transferred_on: d.transferredOn,
          })
          .select('id'),
      )
    },
    onSuccess: async () => {
      // Prefix keys: every month of both ledgers, since the date is free to pick.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ledger-month'] }),
        queryClient.invalidateQueries({ queryKey: ['transfers'] }),
      ])
    },
  })
}
