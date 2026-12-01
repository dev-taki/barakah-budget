import { phoneAuthEnabled } from './authMode'

describe('phoneAuthEnabled', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('is false when VITE_AUTH_MODE is unset', () => {
    expect(phoneAuthEnabled()).toBe(false)
  })

  it('is true when VITE_AUTH_MODE is "phone"', () => {
    vi.stubEnv('VITE_AUTH_MODE', 'phone')
    expect(phoneAuthEnabled()).toBe(true)
  })

  it('is false for any other value', () => {
    vi.stubEnv('VITE_AUTH_MODE', 'email')
    expect(phoneAuthEnabled()).toBe(false)
  })
})
