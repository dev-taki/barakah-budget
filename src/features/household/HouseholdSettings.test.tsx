import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { createHousehold, fetchMembers, useMyHousehold } from './api'
import HouseholdSettings from './HouseholdSettings'

vi.mock('@/features/auth/useSession', () => ({
  useSession: () => ({ session: { user: { id: 'mother' } }, loading: false }),
}))
vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  useMyHousehold: vi.fn(),
  fetchMembers: vi.fn(),
  createHousehold: vi.fn(),
}))

const daughters = { id: 'd', name: 'মেয়ের সংসার', ownerId: 'daughter', ledgerId: 'ld' }

function setup(mine: Record<string, unknown>) {
  vi.mocked(useMyHousehold).mockReturnValue({
    memberships: [],
    household: null,
    role: null,
    partnerHousehold: null,
    select: vi.fn(),
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    ...mine,
  } as never)
  vi.mocked(fetchMembers).mockResolvedValue([])
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/settings/household']}>
        <Routes>
          <Route path="/settings/household" element={<HouseholdSettings />} />
          <Route path="/ledger/household" element={<p>household ledger</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('HouseholdSettings', () => {
  it('lets a viewer-only member start their own household', async () => {
    vi.mocked(createHousehold).mockResolvedValue('own')
    localStorage.clear()
    setup({ household: daughters, role: 'viewer', memberships: [{ household: daughters, role: 'viewer' }] })
    expect(screen.getByRole('heading', { name: 'নিজের সংসার শুরু করুন' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('সংসারের নাম'), 'আমার সংসার')
    await userEvent.click(screen.getByRole('button', { name: 'সংসার তৈরি করুন' }))
    await waitFor(() => expect(createHousehold).toHaveBeenCalledWith('আমার সংসার'))
    expect(await screen.findByText('household ledger')).toBeInTheDocument()
    expect(localStorage.getItem('barakah:selected-household:mother')).toBe('own')
  })

  it('does not offer a second household to a partner', () => {
    const own = { id: 'own', name: 'আমার সংসার', ownerId: 'mother', ledgerId: 'lo' }
    setup({ household: own, role: 'partner', partnerHousehold: own })
    expect(screen.queryByRole('heading', { name: 'নিজের সংসার শুরু করুন' })).not.toBeInTheDocument()
  })

  it('works with no household at all', () => {
    setup({})
    expect(screen.getByText(/এখন আপনি কোনো সংসারে নেই/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'নিজের সংসার শুরু করুন' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'আমন্ত্রণ লিংক আছে' })).toHaveAttribute('href', '/onboarding')
  })
})
