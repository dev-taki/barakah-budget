import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useAddExpense } from './api'

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({ insert: () => ({ select: async () => ({ data: [{ id: 'e1' }], error: null }) }) }),
  },
}))

describe('useAddExpense', () => {
  it('refreshes every month of the ledger, since the expense may be dated in another month', async () => {
    const client = new QueryClient()
    for (const key of [
      ['ledger-month', 'L1', '2026-11-01'],
      ['ledger-month', 'L1', '2026-10-01'],
      ['expenses', 'L1', '2026-10-01'],
      ['ledger-month', 'OTHER', '2026-10-01'],
    ]) {
      client.setQueryData(key, {})
    }
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useAddExpense('L1'), { wrapper })
    await act(() =>
      result.current.mutateAsync({
        spentOn: '2026-10-31',
        name: 'চাল',
        itemKey: 'চাল',
        amount: 100,
        paymentMethod: 'cash',
        planItemId: null,
        tier: 'necessity',
      }),
    )
    const invalid = (key: unknown[]) => client.getQueryState(key)?.isInvalidated
    expect(invalid(['ledger-month', 'L1', '2026-11-01'])).toBe(true)
    expect(invalid(['ledger-month', 'L1', '2026-10-01'])).toBe(true)
    expect(invalid(['expenses', 'L1', '2026-10-01'])).toBe(true)
    expect(invalid(['ledger-month', 'OTHER', '2026-10-01'])).toBe(false)
  })
})
