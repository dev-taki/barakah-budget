import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import AuthGate, { HomeRedirect } from './AuthGate'
import { markOnboarded } from '@/features/household/selection'
import { useSession } from './useSession'
import { useMyHousehold } from '@/features/household/api'

vi.mock('./useSession', () => ({ useSession: vi.fn() }))
vi.mock('@/features/household/api', () => ({ useMyHousehold: vi.fn() }))

const household = { id: 'h', name: 'n', ownerId: 'o', ledgerId: 'l' }
const base: {
  household: typeof household | null
  role: string | null
  isLoading: boolean
  isError: boolean
  refetch: () => void
} = { household: null, role: null, isLoading: false, isError: false, refetch: vi.fn() }

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

function setup(path: string, session: boolean, mine: Partial<typeof base>) {
  vi.mocked(useSession).mockReturnValue({
    session: session ? ({ user: { id: 'u' } } as never) : null,
    loading: false,
  })
  vi.mocked(useMyHousehold).mockReturnValue({ ...base, ...mine } as never)
  sessionStorage.clear()
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AuthGate requireHousehold />}>
          <Route path="/ledger/household" element={<p>ledger</p>} />
        </Route>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AuthGate', () => {
  it('sends a signed-out visitor to /signin with next', () => {
    setup('/ledger/household', false, {})
    expect(screen.getByTestId('where')).toHaveTextContent('/signin?next=%2Fledger%2Fhousehold')
  })

  it('sends a signed-in user with no household away from the household ledger, to /', () => {
    setup('/ledger/household', true, {})
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/)
  })

  it('keeps a viewer-only member on the ledger', () => {
    setup('/ledger/household', true, { household, role: 'viewer' })
    expect(screen.getByText('ledger')).toBeInTheDocument()
  })

  it('does not redirect while loading', () => {
    setup('/ledger/household', true, { isLoading: true })
    expect(screen.queryByTestId('where')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('shows a retry state, not onboarding, when the fetch failed', () => {
    setup('/ledger/household', true, { isError: true })
    expect(screen.queryByTestId('where')).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'আবার চেষ্টা করুন' })).toBeInTheDocument()
  })

  it('resumes a remembered invite if sign-in landed elsewhere', () => {
    vi.mocked(useSession).mockReturnValue({ session: { user: { id: 'u' } } as never, loading: false })
    vi.mocked(useMyHousehold).mockReturnValue({ ...base, household, role: 'partner' } as never)
    sessionStorage.setItem('pending-invite-path', '/invite/tok')
    render(
      <MemoryRouter initialEntries={['/ledger/household']}>
        <Routes>
          <Route element={<AuthGate requireHousehold />}>
            <Route path="/ledger/household" element={<p>ledger</p>} />
          </Route>
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByTestId('where')).toHaveTextContent('/invite/tok')
  })
})

describe('without a household', () => {
  function home(onboarded: boolean, mine: Partial<typeof base> = {}) {
    vi.mocked(useSession).mockReturnValue({ session: { user: { id: 'u' } } as never, loading: false })
    vi.mocked(useMyHousehold).mockReturnValue({ ...base, memberships: [], ...mine } as never)
    sessionStorage.clear()
    localStorage.clear()
    if (onboarded) markOnboarded('u')
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<AuthGate />}>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/ledger/personal" element={<p>personal ledger</p>} />
          </Route>
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )
  }

  it('opens the personal ledger for someone who left or skipped onboarding', () => {
    home(true)
    expect(screen.getByText('personal ledger')).toBeInTheDocument()
  })

  it('offers onboarding to someone who has never chosen', () => {
    home(false)
    expect(screen.getByTestId('where')).toHaveTextContent('/onboarding')
  })

  it('opens the household ledger when there is a household, and remembers onboarding is done', () => {
    home(false, { household })
    expect(screen.getByTestId('where')).toHaveTextContent('/ledger/household')
    expect(localStorage.getItem('barakah:onboarded:u')).toBe('1')
  })

  it('lets a user with no household into the personal ledger directly', () => {
    vi.mocked(useSession).mockReturnValue({ session: { user: { id: 'u' } } as never, loading: false })
    vi.mocked(useMyHousehold).mockReturnValue({ ...base, memberships: [] } as never)
    sessionStorage.clear()
    render(
      <MemoryRouter initialEntries={['/ledger/personal']}>
        <Routes>
          <Route element={<AuthGate />}>
            <Route path="/ledger/personal" element={<p>personal ledger</p>} />
          </Route>
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('personal ledger')).toBeInTheDocument()
  })
})
