import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import LedgerLayout from './LedgerLayout'

// The real useMyHousehold runs against a fake Supabase, so the switcher and the role it drives
// are tested together.
const db = vi.hoisted(() => ({
  members: [] as { role: string; household: { id: string; name: string; owner_id: string } }[],
}))

vi.mock('@/lib/supabase', () => {
  const result = (data: unknown) => ({ data, error: null })
  return {
    supabase: {
      from: (table: string) => ({
        select: () => ({
          eq: async () => result(table === 'household_members' ? db.members : []),
          in: async (_col: string, ids: string[]) =>
            result(ids.map((id) => ({ id: `ledger-${id}`, household_id: id }))),
        }),
      }),
    },
  }
})
vi.mock('@/features/auth/useSession', () => ({
  useSession: () => ({ session: { user: { id: 'mother' } }, loading: false }),
}))
vi.mock('./api', () => ({
  usePersonalLedgerId: () => ({ data: 'ledger-personal', isError: false }),
  useProfile: () => ({ data: { locale: 'bn', timezone: 'Asia/Dhaka' }, isError: false }),
  useSetLocale: () => ({ mutate: vi.fn() }),
  useEarliestMonth: () => ({ data: null, isPending: false }),
  useLedgerStatus: () => ({
    status: { income: 0, plannedLeft: 0, spent: 0, availableNow: 0, saved: 0, savingGoal: 0 },
    isError: false,
  }),
}))
vi.mock('@/features/savings/MonthCloseGate', () => ({ default: () => null }))

const home = { id: 'own', name: 'আমার সংসার', owner_id: 'mother' }
const daughter = { id: 'daughter', name: 'মেয়ের সংসার', owner_id: 'daughter' }

function renderAt(kind: 'household' | 'personal') {
  localStorage.clear()
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[`/ledger/${kind}`]}>
        <Routes>
          <Route path={`/ledger/${kind}`} element={<LedgerLayout kind={kind} />}>
            <Route index element={<p>page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('LedgerLayout households', () => {
  it('shows a switcher for a partner who also views another household; the role follows it', async () => {
    db.members = [
      { role: 'viewer', household: daughter },
      { role: 'partner', household: home },
    ]
    renderAt('household')
    const picker = await screen.findByRole('combobox', { name: 'সংসার' })
    // The partner household is the default.
    expect(picker).toHaveValue('own')
    expect(screen.queryByText('আপনি এই হিসাব শুধু দেখতে পারবেন।')).not.toBeInTheDocument()

    await userEvent.selectOptions(picker, 'daughter')
    expect(picker).toHaveValue('daughter')
    expect(screen.getByRole('option', { name: 'মেয়ের সংসার (শুধু দেখা)' })).toBeInTheDocument()
    expect(await screen.findByText('আপনি এই হিসাব শুধু দেখতে পারবেন।')).toBeInTheDocument()
    expect(localStorage.getItem('barakah:selected-household:mother')).toBe('daughter')
  })

  it('shows no switcher with one household', async () => {
    db.members = [{ role: 'partner', household: home }]
    renderAt('household')
    expect(await screen.findByText('page')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'সংসার' })).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'ledger' })).toBeInTheDocument()
  })

  it('hides the household tab without a household', async () => {
    db.members = []
    renderAt('personal')
    expect(await screen.findByText(/এখন আপনি কোনো সংসারে নেই/)).toBeInTheDocument()
    expect(screen.getByText('page')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'ledger' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'আমার হিসাব 🔒' })).not.toBeInTheDocument()
  })
})
