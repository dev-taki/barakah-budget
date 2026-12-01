import { queryClient } from '@/lib/queryClient'
import { supabase } from '@/lib/supabase'
import { signInWithPhone, signOut, verifyPhoneOtp } from './api'

vi.mock('@/lib/supabase', () => ({
  supabase: { auth: { signOut: vi.fn(), signInWithOtp: vi.fn(), verifyOtp: vi.fn() } },
}))

describe('signOut', () => {
  it('drops every cached query, so the next account sees nothing of this one', async () => {
    vi.mocked(supabase.auth.signOut).mockResolvedValue({ error: null })
    queryClient.setQueryData(['my-household', 'u1'], [{ household: { name: 'Home' } }])
    await signOut()
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0)
  })

  it('throws the failure for the caller to show, and keeps the cache', async () => {
    const failure = new Error('network')
    vi.mocked(supabase.auth.signOut).mockResolvedValue({ error: failure } as never)
    queryClient.setQueryData(['profile', 'u1'], { locale: 'bn' })
    await expect(signOut()).rejects.toBe(failure)
    expect(queryClient.getQueryData(['profile', 'u1'])).toEqual({ locale: 'bn' })
    queryClient.clear()
  })
})

describe('signInWithPhone', () => {
  it('requests an OTP for the given phone number', async () => {
    vi.mocked(supabase.auth.signInWithOtp).mockResolvedValue({ error: null } as never)
    await signInWithPhone('+8801712345678')
    expect(supabase.auth.signInWithOtp).toHaveBeenCalledWith({ phone: '+8801712345678' })
  })

  it('throws the failure for the caller to show', async () => {
    const failure = new Error('rate limited')
    vi.mocked(supabase.auth.signInWithOtp).mockResolvedValue({ error: failure } as never)
    await expect(signInWithPhone('+8801712345678')).rejects.toBe(failure)
  })
})

describe('verifyPhoneOtp', () => {
  it('verifies the code for the given phone number', async () => {
    vi.mocked(supabase.auth.verifyOtp).mockResolvedValue({ error: null } as never)
    await verifyPhoneOtp('+8801712345678', '123456')
    expect(supabase.auth.verifyOtp).toHaveBeenCalledWith({
      phone: '+8801712345678',
      token: '123456',
      type: 'sms',
    })
  })

  it('throws the failure for the caller to show', async () => {
    const failure = new Error('invalid code')
    vi.mocked(supabase.auth.verifyOtp).mockResolvedValue({ error: failure } as never)
    await expect(verifyPhoneOtp('+8801712345678', '000000')).rejects.toBe(failure)
  })
})
