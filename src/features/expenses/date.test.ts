import { defaultEntryDate } from './date'

const now = new Date('2026-11-30T17:30:00Z')
describe('defaultEntryDate', () => {
  it('is today in the timezone for the current month', () => {
    expect(defaultEntryDate(now, 'Asia/Dhaka', '2026-11-01')).toBe('2026-11-30')
    expect(defaultEntryDate(now, 'Asia/Dhaka')).toBe('2026-11-30')
  })
  it('is the first day of another viewed month', () => {
    expect(defaultEntryDate(now, 'Asia/Dhaka', '2026-10-01')).toBe('2026-10-01')
    expect(defaultEntryDate(now, 'Asia/Dhaka', '2026-12-01')).toBe('2026-12-01')
  })
})
