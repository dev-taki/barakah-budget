import { queryClient } from '@/lib/queryClient'
import { supabase } from '@/lib/supabase'
import { signOut } from './api'

vi.mock('@/lib/supabase', () => ({ supabase: { auth: { signOut: vi.fn() } } }))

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
