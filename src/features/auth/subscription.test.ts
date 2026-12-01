import { supabase } from '@/lib/supabase'
import { checkSubscribed, subscriptionRequired } from './subscription'

vi.mock('@/lib/supabase', () => ({ supabase: { rpc: vi.fn() } }))

describe('subscriptionRequired', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('is false when VITE_REQUIRE_SUBSCRIPTION is unset', () => {
    expect(subscriptionRequired()).toBe(false)
  })
  it('is true when VITE_REQUIRE_SUBSCRIPTION is "true"', () => {
    vi.stubEnv('VITE_REQUIRE_SUBSCRIPTION', 'true')
    expect(subscriptionRequired()).toBe(true)
  })
  it('is false for any other value', () => {
    vi.stubEnv('VITE_REQUIRE_SUBSCRIPTION', 'false')
    expect(subscriptionRequired()).toBe(false)
  })
})

describe('checkSubscribed', () => {
  it('returns true when the RPC reports an active subscription', async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({ data: true, error: null } as never)
    await expect(checkSubscribed()).resolves.toBe(true)
    expect(supabase.rpc).toHaveBeenCalledWith('is_subscribed')
  })
  it('returns false when the RPC reports no active subscription', async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({ data: false, error: null } as never)
    await expect(checkSubscribed()).resolves.toBe(false)
  })
  it('throws the failure for the caller to show', async () => {
    const failure = new Error('network')
    vi.mocked(supabase.rpc).mockResolvedValue({ data: null, error: failure } as never)
    await expect(checkSubscribed()).rejects.toBe(failure)
  })
})
