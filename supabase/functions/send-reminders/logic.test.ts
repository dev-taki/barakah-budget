import { channelsFor, isGoneStatus, reminderMessage, shouldMarkReminded } from './logic'

describe('reminderMessage', () => {
  it('uses the Bangla copy', () => {
    expect(reminderMessage('bn', true).body).toBe('আজ আর কিছু যোগ করার আছে?')
    expect(reminderMessage('bn', false).body).toBe('আজ এখনো কিছু যোগ করা হয়নি।')
  })
  it('uses the English copy', () => {
    expect(reminderMessage('en', true).body).toBe('Anything else to add today?')
    expect(reminderMessage('en', false).body).toBe('Nothing has been added today.')
  })
  it('falls back to Bangla for an unknown locale', () => {
    expect(reminderMessage('fr', false).body).toBe('আজ এখনো কিছু যোগ করা হয়নি।')
  })
})

describe('channelsFor', () => {
  it('tries each enabled channel', () => {
    expect(channelsFor({ email: 'a@b.c', want_email: true, want_push: true })).toEqual(['email', 'push'])
    expect(channelsFor({ email: 'a@b.c', want_email: false, want_push: true })).toEqual(['push'])
  })
  it('skips email when there is no address', () => {
    expect(channelsFor({ email: null, want_email: true, want_push: false })).toEqual([])
  })
})

describe('shouldMarkReminded', () => {
  it('marks when nothing was enabled', () => {
    expect(shouldMarkReminded([])).toBe(true)
  })
  it('marks when at least one channel succeeded', () => {
    expect(shouldMarkReminded([{ channel: 'email', ok: false }, { channel: 'push', ok: true }])).toBe(true)
  })
  it('does not mark when every attempted channel failed', () => {
    expect(shouldMarkReminded([{ channel: 'email', ok: false }])).toBe(false)
  })
})

describe('isGoneStatus', () => {
  it('is true for 404 and 410 only', () => {
    expect(isGoneStatus(404)).toBe(true)
    expect(isGoneStatus(410)).toBe(true)
    expect(isGoneStatus(500)).toBe(false)
    expect(isGoneStatus(undefined)).toBe(false)
  })
})
