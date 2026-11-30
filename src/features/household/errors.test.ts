import { extractInviteToken, householdErrorKey } from './api'

describe('householdErrorKey', () => {
  it('maps by SQLSTATE code, not message text', () => {
    expect(householdErrorKey({ code: '23505', message: 'anything' }, 'create')).toBe('errors.alreadyPartner')
    expect(householdErrorKey({ code: '23505' }, 'accept')).toBe('errors.alreadyPartner')
    expect(householdErrorKey({ code: 'P0002' }, 'accept')).toBe('errors.invalidInvite')
    expect(householdErrorKey({ code: '22023' }, 'leave')).toBe('errors.lastPartner')
    expect(householdErrorKey({ code: '22023' }, 'create')).toBe('errors.nameRequired')
    expect(householdErrorKey({ code: '42501' }, 'other')).toBe('errors.notOwner')
    expect(householdErrorKey(new Error('boom'), 'other')).toBe('errors.generic')
  })
})

describe('extractInviteToken', () => {
  it('takes the token from a pasted link or a bare token', () => {
    expect(extractInviteToken(' https://app.example/invite/abc-_123?x=1 ')).toBe('abc-_123')
    expect(extractInviteToken('abc-_123')).toBe('abc-_123')
  })
})
