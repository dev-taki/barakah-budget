export type SectorKind = 'emergency' | 'sadaqah' | 'investment' | 'goal' | 'custom' | 'unallocated';

export type SectorSplit = { id: string; splitPercent: number | null; kind: string };
export type Allocation = { sectorId: string; amount: number };

const toPaisa = (taka: number): number => Math.round(taka * 100);
const fromPaisa = (paisa: number): number => paisa / 100;

/** Sums money in integer paisa so 0.1 + 0.2 is 0.3, not 0.30000000000000004. */
export function addMoney(...amounts: number[]): number {
  return fromPaisa(amounts.reduce((acc, a) => acc + toPaisa(a), 0));
}

/** Total of the split percents, exact to two places. */
export function percentTotal(percents: number[]): number {
  return percents.reduce((acc, p) => acc + Math.round(p * 100), 0) / 100;
}

/**
 * Splits what was saved by percent into whole taka per sector. The rounding remainder and any
 * percent nobody claimed go to the unallocated sector, so nothing disappears. A suggestion only.
 * Nothing saved (or a loss) suggests nothing.
 */
export function suggestAllocation(saved: number, sectors: SectorSplit[]): Allocation[] {
  const savedPaisa = toPaisa(saved);
  if (savedPaisa <= 0 || sectors.length === 0) return [];

  const rows = sectors.map((s) => {
    const hundredths = s.kind === 'unallocated' || s.splitPercent == null ? 0 : Math.round(s.splitPercent * 100);
    const wholeTaka = Math.floor(Math.floor((savedPaisa * hundredths) / 10000) / 100);
    return { sectorId: s.id, kind: s.kind, paisa: wholeTaka * 100 };
  });
  const remainder = savedPaisa - rows.reduce((acc, r) => acc + r.paisa, 0);
  const sink = rows.find((r) => r.kind === 'unallocated') ?? rows[0];
  sink.paisa += remainder;
  return rows.map((r) => ({ sectorId: r.sectorId, amount: fromPaisa(r.paisa) }));
}

/** Three to six months of average spending, the usual emergency-fund range. */
export function emergencyTarget(avgMonthlySpent: number): { min: number; max: number } {
  return { min: avgMonthlySpent * 3, max: avgMonthlySpent * 6 };
}

/** A month needs closing once it has ended and has no close row. Months are `YYYY-MM-01` keys. */
export function needsMonthClose(month: string, currentMonth: string, closed: ReadonlySet<string>): boolean {
  return month < currentMonth && !closed.has(month);
}

/** The earliest ended month that has a ledger row and no close row, or null when none is due. */
export function nextMonthToClose(months: string[], currentMonth: string, closed: ReadonlySet<string>): string | null {
  return [...months].sort().find((m) => needsMonthClose(m, currentMonth, closed)) ?? null;
}
