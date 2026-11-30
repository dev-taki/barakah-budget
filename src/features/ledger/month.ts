export type IncomeKind = 'exact' | 'average'
export type IncomeLineDraft = { label: string; amount: number; kind: IncomeKind }

/** Moves a month key (first of the month, YYYY-MM-01) by whole months. */
export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number)
  const index = y * 12 + (m - 1) + delta
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return `${year}-${String(month).padStart(2, '0')}-01`
}

/** Keeps a requested month inside [min, max]; anything invalid or outside falls back to `fallback`. */
export function resolveMonth(
  requested: string | null,
  bounds: { min: string; max: string },
  fallback: string,
): string {
  if (!requested || !/^\d{4}-\d{2}-01$/.test(requested)) return fallback
  return requested >= bounds.min && requested <= bounds.max ? requested : fallback
}
