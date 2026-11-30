import { channelsFor, isAuthorized, isGoneStatus, reminderMessage, shouldRelease, shouldSend } from './logic'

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

describe('shouldRelease', () => {
  it('keeps the claim when nothing was enabled', () => {
    expect(shouldRelease([])).toBe(false)
  })
  it('keeps the claim when at least one channel succeeded', () => {
    expect(shouldRelease([{ channel: 'email', ok: false }, { channel: 'push', ok: true }])).toBe(false)
  })
  it('releases the claim when every attempted channel failed, so the next run retries', () => {
    expect(shouldRelease([{ channel: 'email', ok: false }])).toBe(true)
    expect(shouldRelease([{ channel: 'email', ok: false }, { channel: 'push', ok: false }])).toBe(true)
  })
})

describe('shouldSend', () => {
  it('sends only when this run won the claim', () => {
    expect(shouldSend(true)).toBe(true)
    expect(shouldSend(false)).toBe(false)
    expect(shouldSend(null)).toBe(false)
    expect(shouldSend(undefined)).toBe(false)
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

describe('isAuthorized', () => {
  it('accepts exactly the bearer service key', () => {
    expect(isAuthorized('Bearer abc', 'abc')).toBe(true)
  })
  it('rejects a wrong or missing header', () => {
    expect(isAuthorized('Bearer abd', 'abc')).toBe(false)
    expect(isAuthorized(null, 'abc')).toBe(false)
    expect(isAuthorized('abc', 'abc')).toBe(false)
  })
  it('never authorizes when the service key is unset or empty', () => {
    expect(isAuthorized('Bearer undefined', undefined)).toBe(false)
    expect(isAuthorized('Bearer ', '')).toBe(false)
    expect(isAuthorized('Bearer null', null)).toBe(false)
  })
})
