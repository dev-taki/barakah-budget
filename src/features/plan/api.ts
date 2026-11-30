import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Answers, Tier } from '@/domain/classify'
import { supabase } from '@/lib/supabase'
import { ledgerMonthKey } from '@/features/ledger/api'

export type Verdict = { tier: Tier; answers: Answers; overrideReason: string | null }
export type PlanItem = {
  id: string
  name: string
  itemKey: string
  quantity: number
  unitPrice: number
  tier: Tier
  excess: boolean
}
export type PlanItemDraft = Omit<PlanItem, 'id'>

export const verdictKeyPrefix = (ledgerId: string) => ['verdict', ledgerId] as const
export const verdictKey = (ledgerId: string, itemKey: string) => ['verdict', ledgerId, itemKey] as const
export const planItemsKey = (ledgerId: string, month: string) => ['plan-items', ledgerId, month] as const

const ok = <D>(r: { data: D; error: unknown }): NonNullable<D> => {
  if (r.error) throw r.error
  return r.data as NonNullable<D>
}

/** The remembered verdict for an item key in this ledger, or null when it was never classified. */
export function useVerdict(ledgerId: string, itemKey: string) {
  return useQuery({
    queryKey: verdictKey(ledgerId, itemKey),
    enabled: !!ledgerId && !!itemKey,
    gcTime: 0,
    queryFn: async (): Promise<Verdict | null> => {
      const { data, error } = await supabase
        .from('verdicts')
        .select('tier, answers, override_reason')
        .eq('ledger_id', ledgerId)
        .eq('item_key', itemKey)
        .maybeSingle()
      if (error) throw error
      if (!data) return null
      return {
        tier: data.tier as Tier,
        answers: data.answers as Answers,
        overrideReason: (data.override_reason as string | null) ?? null,
      }
    },
  })
}

export async function saveVerdict(
  ledgerId: string,
  itemKey: string,
  v: { tier: Tier; answers: Answers; overrideReason?: string },
): Promise<void> {
  const { error } = await supabase.from('verdicts').upsert(
    {
      ledger_id: ledgerId,
      item_key: itemKey,
      tier: v.tier,
      answers: v.answers,
      override_reason: v.overrideReason ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'ledger_id,item_key' },
  )
  if (error) throw error
}

export function usePlanItems(ledgerId: string, month: string) {
  return useQuery({
    queryKey: planItemsKey(ledgerId, month),
    enabled: !!ledgerId,
    queryFn: async (): Promise<PlanItem[]> =>
      ok(
        await supabase
          .from('plan_items')
          .select('id, name, item_key, quantity, unit_price, tier, excess')
          .eq('ledger_id', ledgerId)
          .eq('month', month)
          .order('name'),
      ).map((r) => ({
        id: r.id as string,
        name: r.name as string,
        itemKey: r.item_key as string,
        quantity: Number(r.quantity),
        unitPrice: Number(r.unit_price),
        tier: r.tier as Tier,
        excess: !!r.excess,
      })),
  })
}

export function usePlanActions(ledgerId: string, month: string) {
  const queryClient = useQueryClient()
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: planItemsKey(ledgerId, month) }),
      queryClient.invalidateQueries({ queryKey: ledgerMonthKey(ledgerId, month) }),
      queryClient.invalidateQueries({ queryKey: verdictKeyPrefix(ledgerId) }),
    ])
  }
  const add = useMutation({
    mutationFn: async (d: PlanItemDraft) => {
      ok(
        await supabase
          .from('plan_items')
          .insert({
            ledger_id: ledgerId,
            month,
            name: d.name,
            item_key: d.itemKey,
            quantity: d.quantity,
            unit_price: d.unitPrice,
            tier: d.tier,
            excess: d.excess,
          })
          .select('id'),
      )
    },
    onSuccess: refresh,
  })
  // created_by is immutable (trigger), so an update never sends it.
  const update = useMutation({
    mutationFn: async (v: { id: string; quantity: number; unitPrice: number }) => {
      ok(
        await supabase
          .from('plan_items')
          .update({ quantity: v.quantity, unit_price: v.unitPrice })
          .eq('id', v.id)
          .select('id'),
      )
    },
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      ok(await supabase.from('plan_items').delete().eq('id', id).select('id'))
    },
    onSuccess: refresh,
  })
  return { add, update, remove, refresh }
}
