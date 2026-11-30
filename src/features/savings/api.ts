import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addMoney } from '@/domain/savings'
import type { SectorKind } from '@/domain/savings'
import { nextMonthStart } from '@/features/ledger/api'
import { shiftMonth } from '@/features/ledger/month'
import { supabase } from '@/lib/supabase'
import { SEEDED_SECTOR_NAMES } from './sectorName'

export type Sector = {
  id: string
  name: string
  kind: SectorKind
  targetAmount: number | null
  splitPercent: number | null
  splitAmount: number | null
  sort: number
  balance: number
}

export const sectorsKey = (ledgerId: string) => ['sectors', ledgerId] as const
export const closedMonthsKey = (ledgerId: string) => ['closed-months', ledgerId] as const
export const monthRowsKey = (ledgerId: string) => ['month-rows', ledgerId] as const

const ok = <D>(r: { data: D; error: unknown }): NonNullable<D> => {
  if (r.error) throw r.error
  return r.data as NonNullable<D>
}

export function useSectors(ledgerId: string) {
  return useQuery({
    queryKey: sectorsKey(ledgerId),
    enabled: !!ledgerId,
    queryFn: async (): Promise<Sector[]> => {
      const [sectors, balances] = await Promise.all([
        supabase
          .from('savings_sectors')
          .select('id, name, kind, target_amount, split_percent, split_amount, sort')
          .eq('ledger_id', ledgerId)
          .order('sort')
          .order('name'),
        supabase.from('sector_balances').select('sector_id, balance').eq('ledger_id', ledgerId),
      ])
      const balance = new Map(ok(balances).map((b) => [b.sector_id as string, Number(b.balance)]))
      return ok(sectors).map((s) => ({
        id: s.id as string,
        name: s.name as string,
        kind: s.kind as SectorKind,
        targetAmount: s.target_amount == null ? null : Number(s.target_amount),
        splitPercent: s.split_percent == null ? null : Number(s.split_percent),
        splitAmount: s.split_amount == null ? null : Number(s.split_amount),
        sort: Number(s.sort),
        balance: balance.get(s.id as string) ?? 0,
      }))
    },
  })
}

/** Months of this ledger that already have a close row. */
export function useClosedMonths(ledgerId: string) {
  return useQuery({
    queryKey: closedMonthsKey(ledgerId),
    enabled: !!ledgerId,
    queryFn: async () =>
      new Set(ok(await supabase.from('month_closes').select('month').eq('ledger_id', ledgerId)).map((r) => r.month as string)),
  })
}

/** Months this ledger has been opened for: the only ones worth closing. */
export function useMonthRows(ledgerId: string) {
  return useQuery({
    queryKey: monthRowsKey(ledgerId),
    enabled: !!ledgerId,
    queryFn: async () =>
      ok(await supabase.from('months').select('month').eq('ledger_id', ledgerId)).map((r) => r.month as string),
  })
}

/** Average monthly spending over up to the three months before `month` (this month if none). */
export function useAverageSpent(ledgerId: string, month: string) {
  return useQuery({
    queryKey: ['average-spent', ledgerId, month],
    enabled: !!ledgerId && !!month,
    queryFn: async (): Promise<number | null> => {
      const from = shiftMonth(month, -3)
      const rows = ok(
        await supabase
          .from('expenses')
          .select('amount, spent_on')
          .eq('ledger_id', ledgerId)
          .gte('spent_on', from)
          .lt('spent_on', nextMonthStart(month)),
      )
      const perMonth = new Map<string, number[]>()
      for (const r of rows) {
        const key = `${String(r.spent_on).slice(0, 7)}-01`
        perMonth.set(key, [...(perMonth.get(key) ?? []), Number(r.amount)])
      }
      // The viewed month is partial while it runs, so it counts only when nothing earlier exists.
      const earlier = [...perMonth.entries()].filter(([k]) => k < month)
      const used = earlier.length > 0 ? earlier : [...perMonth.entries()]
      if (used.length === 0) return null
      return addMoney(...used.map(([, xs]) => addMoney(...xs))) / used.length
    },
  })
}

export type SectorPatch = { name?: string; targetAmount?: number | null }
export type SplitDraft = { id: string; percent: number | null; amount: number | null }

export function useSectorActions(ledgerId: string, month: string) {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: sectorsKey(ledgerId) })
  const useAction = <V, R = void>(fn: (v: V) => Promise<R>) => useMutation({ mutationFn: fn, onSuccess: refresh })

  const addCustom = useAction(async (name: string): Promise<string> => {
    const row = ok(
      await supabase.from('savings_sectors').insert({ ledger_id: ledgerId, name, kind: 'custom', sort: 100 }).select('id').single(),
    )
    return row.id as string
  })
  // The Sunnah template's family sector: marked by its kind, stored under its seeded name so it
  // shows in the reader's language until someone renames it.
  const addFamily = useAction(async (): Promise<string> => {
    const row = ok(
      await supabase
        .from('savings_sectors')
        .insert({ ledger_id: ledgerId, name: SEEDED_SECTOR_NAMES.family, kind: 'family', sort: 6 })
        .select('id')
        .single(),
    )
    return row.id as string
  })
  const update = useAction(async ({ id, patch }: { id: string; patch: SectorPatch }) => {
    const row: Record<string, unknown> = {}
    if (patch.name !== undefined) row.name = patch.name
    if (patch.targetAmount !== undefined) row.target_amount = patch.targetAmount
    const updated = ok(await supabase.from('savings_sectors').update(row).eq('id', id).select('id'))
    if (updated.length === 0) throw new Error('sector not updated')
  })
  // One RPC: every split lands, or none does (the percents may not pass 100).
  const setSplits = useAction(async (splits: SplitDraft[]) => {
    const { error } = await supabase.rpc('set_sector_splits', {
      p_ledger: ledgerId,
      p_splits: splits.map((x) => ({ sector_id: x.id, percent: x.percent, amount: x.amount })),
    })
    if (error) throw error
  })
  const remove = useAction(async (id: string) => {
    // The delete policy refuses a sector that holds money; that shows up as zero rows, not an error.
    const gone = ok(await supabase.from('savings_sectors').delete().eq('id', id).select('id'))
    if (gone.length === 0) throw new Error('sector not deleted')
  })
  const withdraw = useAction(async (v: { sectorId: string; amount: number; note: string }) => {
    ok(
      await supabase
        .from('sector_entries')
        .insert({ sector_id: v.sectorId, month, amount: -v.amount, note: v.note || null })
        .select('id'),
    )
  })
  // One statement, so both sides land or neither does.
  const move = useAction(async (v: { fromId: string; toId: string; amount: number; note: string }) => {
    ok(
      await supabase
        .from('sector_entries')
        .insert([
          { sector_id: v.fromId, month, amount: -v.amount, note: v.note || null },
          { sector_id: v.toId, month, amount: v.amount, note: v.note || null },
        ])
        .select('id'),
    )
  })
  return { addCustom, addFamily, update, setSplits, remove, withdraw, move }
}

export type CloseEntry = { sectorId: string; amount: number; note?: string }

export function useCloseMonth(ledgerId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: { month: string; entries: CloseEntry[] }) => {
      const { error } = await supabase.rpc('close_month', {
        p_ledger: ledgerId,
        p_month: v.month,
        p_entries: v.entries.map((e) => ({ sector_id: e.sectorId, amount: e.amount, note: e.note ?? null })),
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: sectorsKey(ledgerId) }),
        queryClient.invalidateQueries({ queryKey: closedMonthsKey(ledgerId) }),
        queryClient.invalidateQueries({ queryKey: ['ledger-month', ledgerId] }),
      ])
    },
  })
}
