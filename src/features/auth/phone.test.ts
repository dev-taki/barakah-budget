import { toE164Bangladesh } from './phone'

describe('toE164Bangladesh', () => {
  it('converts a plain 11-digit Bangladeshi number', () => {
    expect(toE164Bangladesh('01712345678')).toBe('+8801712345678')
  })

  it('strips spaces and dashes before converting', () => {
    expect(toE164Bangladesh('017-1234 5678')).toBe('+8801712345678')
  })

  it('rejects a number missing the leading 0', () => {
    expect(toE164Bangladesh('1712345678')).toBeNull()
  })

  it('rejects a number that is too short', () => {
    expect(toE164Bangladesh('0171234567')).toBeNull()
  })

  it('rejects a number already in international form (out of scope)', () => {
    expect(toE164Bangladesh('+8801712345678')).toBeNull()
  })

  it('rejects a non-mobile prefix (3rd digit must be 3-9)', () => {
    expect(toE164Bangladesh('01212345678')).toBeNull()
  })

  it('converts a number typed in Bangla digits', () => {
    expect(toE164Bangladesh('০১৭১২৩৪৫৬৭৮')).toBe('+8801712345678')
  })
})
