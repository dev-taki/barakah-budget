import { monthKey } from './month'
import {
  addMoney,
  emergencyTarget,
  needsMonthClose,
  nextMonthToClose,
  percentTotal,
  suggestAllocation,
  type SectorSplit,
} from './savings'

const defaults: SectorSplit[] = [
  { id: 'em', kind: 'emergency', splitPercent: 40 },
  { id: 'sa', kind: 'sadaqah', splitPercent: 10 },
  { id: 'in', kind: 'investment', splitPercent: 30 },
  { id: 'go', kind: 'goal', splitPercent: 20 },
  { id: 'un', kind: 'unallocated', splitPercent: null },
]
const amountOf = (r: { sectorId: string; amount: number }[], id: string) => r.find((x) => x.sectorId === id)?.amount

describe('suggestAllocation', () => {
  it('splits 10001 by the default percents and sends the 1 taka remainder to unallocated', () => {
    const r = suggestAllocation(10001, defaults)
    expect(r.map((x) => x.amount)).toEqual([4000, 1000, 3000, 2000, 1])
    expect(r.reduce((s, x) => s + x.amount, 0)).toBe(10001)
  })

  it('sends undistributed percent to unallocated when the split sums to 70%', () => {
    const seventy = defaults.map((s) => (s.id === 'go' ? { ...s, splitPercent: 0 } : s)).map((s) =>
      s.id === 'in' ? { ...s, splitPercent: 20 } : s,
    )
    const r = suggestAllocation(1000, seventy)
    expect(amountOf(r, 'em')).toBe(400)
    expect(amountOf(r, 'un')).toBe(300)
    expect(r.reduce((s, x) => s + x.amount, 0)).toBe(1000)
  })

  it('returns [] when nothing was saved', () => {
    expect(suggestAllocation(-500, defaults)).toEqual([])
    expect(suggestAllocation(0, defaults)).toEqual([])
  })

  it('keeps a fractional remainder exact to two places and conserves the total', () => {
    const r = suggestAllocation(1000.5, defaults)
    expect(amountOf(r, 'em')).toBe(400)
    expect(amountOf(r, 'un')).toBe(0.5)
    expect(addMoney(...r.map((x) => x.amount))).toBe(1000.5)
  })

  it('puts the remainder in the first sector when there is no unallocated sector', () => {
    const r = suggestAllocation(101, defaults.slice(0, 4))
    expect(addMoney(...r.map((x) => x.amount))).toBe(101)
  })
})

describe('suggestAllocation with fixed amounts and bad data', () => {
  it('takes fixed amounts first, then percents of the remainder, then the leftover to unallocated', () => {
    const sectors: SectorSplit[] = [
      { id: 'em', kind: 'emergency', splitPercent: null, splitAmount: 3000 },
      { id: 'sa', kind: 'sadaqah', splitPercent: 10 },
      { id: 'in', kind: 'investment', splitPercent: 30 },
      { id: 'go', kind: 'goal', splitPercent: 20 },
      { id: 'un', kind: 'unallocated', splitPercent: null },
    ]
    const r = suggestAllocation(10000, sectors)
    expect(r.map((x) => x.amount)).toEqual([3000, 700, 2100, 1400, 2800])
  })

  it('caps fixed amounts by what remains and never goes negative', () => {
    const sectors: SectorSplit[] = [
      { id: 'a', kind: 'emergency', splitPercent: null, splitAmount: 800 },
      { id: 'b', kind: 'goal', splitPercent: null, splitAmount: 800 },
      { id: 'un', kind: 'unallocated', splitPercent: null },
    ]
    const r = suggestAllocation(1000, sectors)
    expect(r.map((x) => x.amount)).toEqual([800, 200, 0])
  })

  it('never emits a negative amount when percents sum to 140', () => {
    const sectors: SectorSplit[] = [
      { id: 'a', kind: 'emergency', splitPercent: 40 },
      { id: 'b', kind: 'sadaqah', splitPercent: 30 },
      { id: 'c', kind: 'investment', splitPercent: 40 },
      { id: 'd', kind: 'goal', splitPercent: 30 },
      { id: 'un', kind: 'unallocated', splitPercent: null },
    ]
    const r = suggestAllocation(10000, sectors)
    expect(r.every((x) => x.amount >= 0)).toBe(true)
    expect(addMoney(...r.map((x) => x.amount))).toBe(10000)
  })
})

describe('emergencyTarget', () => {
  it('is three to six months of spending', () => {
    expect(emergencyTarget(20000)).toEqual({ min: 60000, max: 120000 })
  })
})

describe('percentTotal and addMoney', () => {
  it('sums percents without float drift', () => {
    expect(percentTotal([33.33, 33.33, 33.34])).toBe(100)
    expect(percentTotal([0.1, 0.2])).toBe(0.3)
  })
  it('sums money to two places', () => {
    expect(addMoney(0.1, 0.2)).toBe(0.3)
  })
})

describe('needsMonthClose', () => {
  it('is true only for an ended month with no close row', () => {
    expect(needsMonthClose('2026-10-01', '2026-11-01', new Set())).toBe(true)
    expect(needsMonthClose('2026-11-01', '2026-11-01', new Set())).toBe(false)
    expect(needsMonthClose('2026-12-01', '2026-11-01', new Set())).toBe(false)
    expect(needsMonthClose('2026-10-01', '2026-11-01', new Set(['2026-10-01']))).toBe(false)
  })
})

describe('nextMonthToClose', () => {
  it('picks the earliest ended month that has data and no close row', () => {
    const months = ['2026-09-01', '2026-10-01', '2026-11-01']
    expect(nextMonthToClose(months, '2026-11-01', new Set())).toBe('2026-09-01')
    expect(nextMonthToClose(months, '2026-11-01', new Set(['2026-09-01']))).toBe('2026-10-01')
    expect(nextMonthToClose(months, '2026-11-01', new Set(['2026-09-01', '2026-10-01']))).toBeNull()
    expect(nextMonthToClose([], '2026-11-01', new Set())).toBeNull()
  })
})

describe('needsMonthClose on the profile clock', () => {
  it('agrees with the server bound at 2026-11-30 18:30 UTC (already December in Dhaka)', () => {
    const at = new Date('2026-11-30T18:30:00Z')
    expect(needsMonthClose('2026-11-01', monthKey(at, 'Asia/Dhaka'), new Set())).toBe(true)
    expect(needsMonthClose('2026-11-01', monthKey(at, 'UTC'), new Set())).toBe(false)
    expect(needsMonthClose('2026-12-01', monthKey(at, 'Asia/Dhaka'), new Set())).toBe(false)
  })
})
