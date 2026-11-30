/** Taka to integer paisa, rounded; money is never summed as floating-point taka. */
export const toPaisa = (taka: number): number => Math.round(taka * 100)

/** Integer paisa back to taka. Adding 0 turns a negative zero into zero, so it never shows as "-0". */
export const fromPaisa = (paisa: number): number => paisa / 100 + 0

/** Sums money in integer paisa so 0.1 + 0.2 is 0.3, not 0.30000000000000004. */
export function addMoney(...amounts: number[]): number {
  return fromPaisa(amounts.reduce((acc, a) => acc + toPaisa(a), 0))
}

/** The total of one plan line, rounded to the paisa. */
export function lineTotal(quantity: number, unitPrice: number): number {
  return fromPaisa(toPaisa(quantity * unitPrice))
}
