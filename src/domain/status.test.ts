import { describe, expect, it } from 'vitest';
import {
  computeStatus,
  goalShortfall,
  previewAdd,
  suggestSavingGoal,
  wantChecks,
  type StatusInput,
} from './status';

const base: StatusInput = {
  incomeLines: [30000, 20000],
  transfersIn: [2000],
  transfersOut: [],
  plannedTotals: [20000, 9600],
  expenses: [15000],
  savingGoal: 8000,
};

describe('computeStatus', () => {
  it('applies the ledger formulas to the reference figures', () => {
    expect(computeStatus(base)).toEqual({
      income: 52000,
      plannedLeft: 14400,
      spent: 15000,
      availableNow: 29000,
      saved: 37000,
      savingGoal: 8000,
    });
  });

  it('subtracts transfers out from income', () => {
    const s = computeStatus({ ...base, transfersOut: [1000] });
    expect(s.income).toBe(51000);
  });

  it('works with zero income and never yields NaN', () => {
    const s = computeStatus({
      incomeLines: [],
      transfersIn: [],
      transfersOut: [],
      plannedTotals: [],
      expenses: [500],
      savingGoal: 0,
    });
    expect(s.availableNow).toBe(-500);
    expect(s.saved).toBe(-500);
    for (const v of Object.values(s)) {
      expect(Number.isNaN(v)).toBe(false);
    }
  });
});

describe('wantChecks', () => {
  it('reports affordTwice true when twice the item fits in plannedLeft', () => {
    const s = computeStatus(base);
    expect(wantChecks(3500, s)).toEqual({ affordTwice: true, fullAmountNow: true });
  });

  it('reports affordTwice false when plannedLeft is too small', () => {
    const s = computeStatus({ ...base, plannedTotals: [20000, 18000] });
    expect(s.plannedLeft).toBe(6000);
    expect(s.plannedLeft).toBeLessThan(2 * 3500);
    expect(wantChecks(3500, s).affordTwice).toBe(false);
    expect(wantChecks(3500, s).fullAmountNow).toBe(true);
  });

  it('reports both checks false with zero income and a negative available balance', () => {
    const s = computeStatus({
      incomeLines: [],
      transfersIn: [],
      transfersOut: [],
      plannedTotals: [],
      expenses: [500],
      savingGoal: 0,
    });
    expect(s.availableNow).toBe(-500);
    expect(wantChecks(100, s)).toEqual({ affordTwice: false, fullAmountNow: false });
  });
});

describe('previewAdd', () => {
  it('an expense lowers availableNow and saved, not plannedLeft', () => {
    const before = computeStatus(base);
    const after = previewAdd(base, { kind: 'expense', amount: 3500 });
    expect(after.availableNow).toBe(before.availableNow - 3500);
    expect(after.saved).toBe(before.saved - 3500);
    expect(after.plannedLeft).toBe(before.plannedLeft);
  });

  it('a plan lowers only plannedLeft', () => {
    const before = computeStatus(base);
    const after = previewAdd(base, { kind: 'plan', amount: 3500 });
    expect(after.plannedLeft).toBe(before.plannedLeft - 3500);
    expect(after.availableNow).toBe(before.availableNow);
    expect(after.saved).toBe(before.saved);
  });
});

describe('goalShortfall', () => {
  it('is the gap between the goal and what is saved', () => {
    const after = computeStatus({ ...base, expenses: [40000] });
    expect(after.saved).toBe(12000);
    expect(goalShortfall(after)).toBe(0);
  });

  it('is positive when saved is below the goal', () => {
    const after = computeStatus({ ...base, expenses: [45000] });
    expect(after.saved).toBe(7000);
    expect(goalShortfall(after)).toBe(1000);
  });
});

describe('suggestSavingGoal', () => {
  it('uses the last three months, drops negatives, and floors the mean to 500', () => {
    expect(suggestSavingGoal([8200, 9900, -300, 7600])).toBe(8500);
  });

  it('returns null with no history', () => {
    expect(suggestSavingGoal([])).toBeNull();
  });
});
