import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'

vi.mock('@/features/auth/useSession', () => ({
  useSession: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}))
vi.mock('@/features/household/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/household/api')>()),
  useMyHousehold: () => {
    const household = { id: 'h1', name: 'ঘর', ownerId: 'u1', ledgerId: 'l1' }
    return {
      memberships: [{ household, role: 'partner' }],
      household,
      role: 'partner',
      partnerHousehold: household,
      select: vi.fn(),
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    }
  },
}))

vi.mock('@/features/ledger/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/ledger/api')>()),
  useProfile: () => ({ data: { locale: 'bn', timezone: 'Asia/Dhaka' }, isError: false, refetch: vi.fn() }),
  usePersonalLedgerId: () => ({ data: 'l2', isError: false, refetch: vi.fn() }),
  useSetLocale: () => ({ mutate: vi.fn() }),
  useEarliestMonth: () => ({ data: null, isPending: false }),
  useLedgerStatus: () => ({
    status: { income: 0, plannedLeft: 0, spent: 0, availableNow: 0, saved: 0, savingGoal: 0 },
    input: {},
    lines: [],
    suggestedGoal: null,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}))

describe('App', () => {
  it('sends / to the household ledger, which shows the app name and both ledger tabs in Bangla', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByText('বারাকাহ বাজেট')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'সংসার' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'আমার হিসাব 🔒' })).toBeInTheDocument()
  })
})
