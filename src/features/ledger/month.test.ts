import { copyForward, shiftMonth } from './month'

describe('shiftMonth', () => {
  it('moves across year boundaries', () => {
    expect(shiftMonth('2026-01-01', -1)).toBe('2025-12-01')
    expect(shiftMonth('2026-12-01', 1)).toBe('2027-01-01')
    expect(shiftMonth('2026-05-01', 0)).toBe('2026-05-01')
  })
})

describe('copyForward', () => {
  it('starts empty when there is no earlier month', () => {
    expect(copyForward(null)).toEqual({ savingGoal: 0, lines: [] })
  })
  it('carries the saving goal and income lines of the earlier month', () => {
    const prev = {
      savingGoal: 5000,
      lines: [
        { label: 'বেতন', amount: 50000, kind: 'exact' as const },
        { label: 'টিউশনি', amount: 4000, kind: 'average' as const },
      ],
    }
    const next = copyForward(prev)
    expect(next).toEqual(prev)
    expect(next.lines).not.toBe(prev.lines)
  })
})
