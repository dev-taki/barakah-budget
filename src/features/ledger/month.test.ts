import { resolveMonth, shiftMonth } from './month'

describe('shiftMonth', () => {
  it('moves across year boundaries', () => {
    expect(shiftMonth('2026-01-01', -1)).toBe('2025-12-01')
    expect(shiftMonth('2026-12-01', 1)).toBe('2027-01-01')
    expect(shiftMonth('2026-05-01', 0)).toBe('2026-05-01')
  })
})

describe('resolveMonth', () => {
  const bounds = { min: '2026-09-01', max: '2026-12-01' }
  const now = '2026-11-01'
  it('accepts a month inside the bounds, edges included', () => {
    expect(resolveMonth('2026-09-01', bounds, now)).toBe('2026-09-01')
    expect(resolveMonth('2026-12-01', bounds, now)).toBe('2026-12-01')
  })
  it('falls back to the current month when out of range, invalid or missing', () => {
    expect(resolveMonth('2026-08-01', bounds, now)).toBe(now)
    expect(resolveMonth('2027-01-01', bounds, now)).toBe(now)
    expect(resolveMonth('2026-11-15', bounds, now)).toBe(now)
    expect(resolveMonth('junk', bounds, now)).toBe(now)
    expect(resolveMonth(null, bounds, now)).toBe(now)
  })
})
