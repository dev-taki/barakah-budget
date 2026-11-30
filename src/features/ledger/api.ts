import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from '@/features/auth/useSession'
import { computeStatus, suggestSavingGoal, type LedgerStatus, type StatusInput } from '@/domain/status'
import { supabase } from '@/lib/supabase'
import { copyForward, shiftMonth, type IncomeKind, type IncomeLineDraft } from './month'

export type IncomeLine = IncomeLineDraft & { id: string }
export type Profile = { locale: 'bn' | 'en'; timezone: string }

export const profileKey = (userId: string | undefined) => ['profile', userId] as const
export const personalLedgerKey = (userId: string | undefined) => ['personal-ledger', userId] as const
export const ledgerMonthKey = (ledgerId: string, month: string) => ['ledger-month', ledgerId, month] as const

const num = (v: unknown): number => Number(v)
const ok = <D>(r: { data: D; error: unknown }): NonNullable<D> => {
  if (r.error) throw r.error
  return r.data as NonNullable<D>
}
/** Like `ok` for a query that may legitimately find no row. */
const maybe = <D>(r: { data: D; error: unknown }): D => {
  if (r.error) throw r.error
  return r.data
}

export function nextMonthStart(month: string): string {
  return shiftMonth(month, 1)
}

export function useProfile() {
  const { session } = useSession()
  const userId = session?.user.id
  return useQuery({
    queryKey: profileKey(userId),
    enabled: !!userId,
    queryFn: async (): Promise<Profile> => {
      const row = ok(
        await supabase.from('profiles').select('locale, timezone').eq('id', userId!).single(),
      )
      return { locale: row.locale === 'en' ? 'en' : 'bn', timezone: row.timezone as string }
    },
  })
}

export function useSetLocale() {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const userId = session?.user.id
  return useMutation({
    mutationFn: async (locale: 'bn' | 'en') => {
      ok(await supabase.from('profiles').update({ locale }).eq('id', userId!).select('id'))
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: profileKey(userId) }),
  })
}

/** The signed-in user's own personal ledger (RLS returns only the owner's). */
export function usePersonalLedgerId() {
  const { session } = useSession()
  const userId = session?.user.id
  return useQuery({
    queryKey: personalLedgerKey(userId),
    enabled: !!userId,
    queryFn: async () =>
      ok(
        await supabase.from('ledgers').select('id').eq('owner_id', userId!).eq('kind', 'personal').single(),
      ).id as string,
  })
}

/**
 * Opens a month: when it has no row yet, creates it with the latest earlier month's saving goal
 * and income lines. The months row is inserted first, so of two devices opening the same month
 * only the one whose insert succeeds copies the lines. A read-only viewer cannot insert, and just
 * sees the month as empty.
 */
export async function ensureMonth(ledgerId: string, month: string): Promise<void> {
  const existing = maybe(
    await supabase.from('months').select('month').eq('ledger_id', ledgerId).eq('month', month).maybeSingle(),
  )
  if (existing) return
  const prevRow = maybe(
    await supabase
      .from('months')
      .select('month, saving_goal')
      .eq('ledger_id', ledgerId)
      .lt('month', month)
      .order('month', { ascending: false })
      .limit(1)
      .maybeSingle(),
  )
  const prevLines = prevRow
    ? ok(
        await supabase
          .from('income_lines')
          .select('label, amount, kind')
          .eq('ledger_id', ledgerId)
          .eq('month', prevRow.month as string),
      )
    : []
  const next = copyForward(
    prevRow
      ? {
          savingGoal: num(prevRow.saving_goal),
          lines: prevLines.map((l) => ({
            label: l.label as string,
            amount: num(l.amount),
            kind: l.kind as IncomeKind,
          })),
        }
      : null,
  )
  const inserted = await supabase
    .from('months')
    .insert({ ledger_id: ledgerId, month, saving_goal: next.savingGoal })
  if (inserted.error) {
    // 23505: another device opened it first. 42501: read-only viewer. Neither is a failure here.
    const code = (inserted.error as { code?: string }).code
    if (code === '23505' || code === '42501') return
    throw inserted.error
  }
  if (next.lines.length > 0) {
    ok(
      await supabase
        .from('income_lines')
        .insert(next.lines.map((l) => ({ ledger_id: ledgerId, month, ...l })))
        .select('id'),
    )
  }
}

type MonthData = { input: StatusInput; lines: IncomeLine[]; pastSaved: number[] }

async function loadMonth(ledgerId: string, month: string): Promise<MonthData> {
  await ensureMonth(ledgerId, month)
  const end = nextMonthStart(month)
  const [monthRow, income, plan, expenses, transfers, past] = await Promise.all([
    supabase.from('months').select('saving_goal').eq('ledger_id', ledgerId).eq('month', month).maybeSingle(),
    supabase.from('income_lines').select('id, label, amount, kind').eq('ledger_id', ledgerId).eq('month', month).order('label'),
    supabase.from('plan_items').select('quantity, unit_price').eq('ledger_id', ledgerId).eq('month', month),
    supabase.from('expenses').select('amount').eq('ledger_id', ledgerId).gte('spent_on', month).lt('spent_on', end),
    supabase.from('transfer_view').select('direction, amount').eq('ledger_id', ledgerId).gte('transferred_on', month).lt('transferred_on', end),
    loadPastSaved(ledgerId, month),
  ])
  const lines = ok(income).map((l) => ({
    id: l.id as string,
    label: l.label as string,
    amount: num(l.amount),
    kind: l.kind as IncomeKind,
  }))
  const tr = ok(transfers)
  return {
    lines,
    pastSaved: past,
    input: {
      incomeLines: lines.map((l) => l.amount),
      transfersIn: tr.filter((r) => r.direction === 'in').map((r) => num(r.amount)),
      transfersOut: tr.filter((r) => r.direction === 'out').map((r) => num(r.amount)),
      plannedTotals: ok(plan).map((p) => num(p.quantity) * num(p.unit_price)),
      expenses: ok(expenses).map((e) => num(e.amount)),
      savingGoal: num(maybe(monthRow)?.saving_goal ?? 0),
    },
  }
}

/** Saved amount of each of the (up to three) most recent earlier months that have a row. */
async function loadPastSaved(ledgerId: string, month: string): Promise<number[]> {
  const rows = ok(
    await supabase
      .from('months')
      .select('month')
      .eq('ledger_id', ledgerId)
      .lt('month', month)
      .order('month', { ascending: false })
      .limit(3),
  )
  const keys = rows.map((r) => r.month as string).reverse()
  const saved = await Promise.all(
    keys.map(async (m) => {
      const end = nextMonthStart(m)
      const [income, expenses, transfers] = await Promise.all([
        supabase.from('income_lines').select('amount').eq('ledger_id', ledgerId).eq('month', m),
        supabase.from('expenses').select('amount').eq('ledger_id', ledgerId).gte('spent_on', m).lt('spent_on', end),
        supabase.from('transfer_view').select('direction, amount').eq('ledger_id', ledgerId).gte('transferred_on', m).lt('transferred_on', end),
      ])
      const tr = ok(transfers)
      return computeStatus({
        incomeLines: ok(income).map((r) => num(r.amount)),
        transfersIn: tr.filter((r) => r.direction === 'in').map((r) => num(r.amount)),
        transfersOut: tr.filter((r) => r.direction === 'out').map((r) => num(r.amount)),
        plannedTotals: [],
        expenses: ok(expenses).map((r) => num(r.amount)),
        savingGoal: 0,
      }).saved
    }),
  )
  return saved
}

const EMPTY_INPUT: StatusInput = {
  incomeLines: [],
  transfersIn: [],
  transfersOut: [],
  plannedTotals: [],
  expenses: [],
  savingGoal: 0,
}

/** The single source of a ledger month's figures: the header and later previews both read it. */
export function useLedgerStatus(ledgerId: string, month: string) {
  const query = useQuery({
    queryKey: ledgerMonthKey(ledgerId, month),
    enabled: !!ledgerId,
    queryFn: () => loadMonth(ledgerId, month),
  })
  const input = query.data?.input ?? EMPTY_INPUT
  const status: LedgerStatus = computeStatus(input)
  return {
    status,
    input,
    lines: query.data?.lines ?? [],
    suggestedGoal: suggestSavingGoal(query.data?.pastSaved ?? []),
    isLoading: query.isPending,
    isError: query.isError,
    refetch: () => void query.refetch(),
  }
}

function useMonthMutation<V>(ledgerId: string, month: string, fn: (v: V) => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ledgerMonthKey(ledgerId, month) }),
  })
}

export function useIncomeActions(ledgerId: string, month: string) {
  const add = useMonthMutation(ledgerId, month, async (l: IncomeLineDraft) => {
    ok(await supabase.from('income_lines').insert({ ledger_id: ledgerId, month, ...l }).select('id'))
  })
  const update = useMonthMutation(ledgerId, month, async (l: IncomeLine) => {
    ok(
      await supabase
        .from('income_lines')
        .update({ label: l.label, amount: l.amount, kind: l.kind })
        .eq('id', l.id)
        .select('id'),
    )
  })
  const remove = useMonthMutation(ledgerId, month, async (id: string) => {
    ok(await supabase.from('income_lines').delete().eq('id', id).select('id'))
  })
  const setGoal = useMonthMutation(ledgerId, month, async (goal: number) => {
    ok(
      await supabase
        .from('months')
        .update({ saving_goal: goal })
        .eq('ledger_id', ledgerId)
        .eq('month', month)
        .select('month'),
    )
  })
  return { add, update, remove, setGoal }
}
