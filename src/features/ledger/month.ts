export type IncomeKind = 'exact' | 'average'
export type IncomeLineDraft = { label: string; amount: number; kind: IncomeKind }
export type MonthSetup = { savingGoal: number; lines: IncomeLineDraft[] }

/** Moves a month key (first of the month, YYYY-MM-01) by whole months. */
export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number)
  const index = y * 12 + (m - 1) + delta
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return `${year}-${String(month).padStart(2, '0')}-01`
}

/** What a month starts with the first time it is opened: the earlier month's goal and income. */
export function copyForward(prev: MonthSetup | null): MonthSetup {
  if (!prev) return { savingGoal: 0, lines: [] }
  return { savingGoal: prev.savingGoal, lines: prev.lines.map((l) => ({ ...l })) }
}
