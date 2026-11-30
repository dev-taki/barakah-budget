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

export function computeStatus(i: StatusInput): LedgerStatus {
  const income = sum(i.incomeLines) + sum(i.transfersIn) - sum(i.transfersOut);
  const spent = sum(i.expenses);
  return {
    income,
    plannedLeft: income - sum(i.plannedTotals) - i.savingGoal,
    spent,
    availableNow: income - spent - i.savingGoal,
    saved: income - spent,
    savingGoal: i.savingGoal,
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
  return {
    affordTwice: 2 * itemTotal <= s.plannedLeft,
    fullAmountNow: itemTotal <= s.availableNow,
  };
}

export function goalShortfall(after: LedgerStatus): number {
  return Math.max(0, after.savingGoal - after.saved);
}

export function suggestSavingGoal(pastSaved: number[]): number | null {
  const recent = pastSaved.slice(-3).filter((x) => x >= 0);
  if (recent.length === 0) return null;
  const mean = sum(recent) / recent.length;
  return Math.floor(mean / 500) * 500;
}
