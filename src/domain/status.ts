import { fromPaisa, toPaisa } from './money';

export type StatusInput = {
  incomeLines: number[];
  transfersIn: number[];
  transfersOut: number[];
  plannedTotals: number[];
  expenses: number[];
  savingGoal: number;
};

export type LedgerStatus = {
  income: number;
  plannedLeft: number;
  spent: number;
  availableNow: number;
  saved: number;
  savingGoal: number;
};

const sum = (xs: number[]): number => xs.reduce((acc, x) => acc + x, 0);
/** A sum in integer paisa; each amount (a plan line total included) is rounded to the paisa first. */
const sumPaisa = (xs: number[]): number => xs.reduce((acc, x) => acc + toPaisa(x), 0);

/**
 * The ledger formulas, computed in integer paisa so fractional taka never drift (150.04 − 100.01
 * − 50.03 is exactly 0, not −2.8e-14), and returned in taka with no negative zero.
 */
export function computeStatus(i: StatusInput): LedgerStatus {
  const income = sumPaisa(i.incomeLines) + sumPaisa(i.transfersIn) - sumPaisa(i.transfersOut);
  const spent = sumPaisa(i.expenses);
  const goal = toPaisa(i.savingGoal);
  return {
    income: fromPaisa(income),
    plannedLeft: fromPaisa(income - sumPaisa(i.plannedTotals) - goal),
    spent: fromPaisa(spent),
    availableNow: fromPaisa(income - spent - goal),
    saved: fromPaisa(income - spent),
    savingGoal: fromPaisa(goal),
  };
}

export function previewAdd(
  i: StatusInput,
  add: { kind: 'plan' | 'expense'; amount: number },
): LedgerStatus {
  const next: StatusInput =
    add.kind === 'plan'
      ? { ...i, plannedTotals: [...i.plannedTotals, add.amount] }
      : { ...i, expenses: [...i.expenses, add.amount] };
  return computeStatus(next);
}

export function wantChecks(
  itemTotal: number,
  s: LedgerStatus,
): { affordTwice: boolean; fullAmountNow: boolean } {
  const item = toPaisa(itemTotal);
  return {
    affordTwice: 2 * item <= toPaisa(s.plannedLeft),
    fullAmountNow: item <= toPaisa(s.availableNow),
  };
}

export function goalShortfall(after: LedgerStatus): number {
  return fromPaisa(Math.max(0, toPaisa(after.savingGoal) - toPaisa(after.saved)));
}

export function suggestSavingGoal(pastSaved: number[]): number | null {
  const recent = pastSaved.slice(-3).filter((x) => x >= 0);
  if (recent.length === 0) return null;
  const mean = sum(recent) / recent.length;
  return Math.floor(mean / 500) * 500;
}
