import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { checkSubscribed } from './subscription'
import { useSubscriptionStatus } from './useSubscriptionStatus'

vi.mock('./subscription', () => ({ checkSubscribed: vi.fn() }))

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

describe('useSubscriptionStatus', () => {
  it('does not call checkSubscribed when disabled', () => {
    renderHook(() => useSubscriptionStatus(false), { wrapper })
    expect(checkSubscribed).not.toHaveBeenCalled()
  })

  it('reports subscribed=true when the check resolves true', async () => {
    vi.mocked(checkSubscribed).mockResolvedValue(true)
    const { result } = renderHook(() => useSubscriptionStatus(true), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.subscribed).toBe(true)
  })

  it('reports isError when the check throws', async () => {
    vi.mocked(checkSubscribed).mockRejectedValue(new Error('network'))
    const { result } = renderHook(() => useSubscriptionStatus(true), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
  })

  it('reports isLoading, not a silent "not loading", while offline and the check is paused', () => {
    onlineManager.setOnline(false)
    try {
      vi.mocked(checkSubscribed).mockResolvedValue(true)
      const { result } = renderHook(() => useSubscriptionStatus(true), { wrapper })
      expect(result.current.isLoading).toBe(true)
      expect(result.current.isError).toBe(false)
      expect(result.current.subscribed).toBeUndefined()
    } finally {
      onlineManager.setOnline(true)
    }
  })
})
