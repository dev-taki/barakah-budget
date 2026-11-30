import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from './App'

vi.mock('@/features/auth/useSession', () => ({
  useSession: () => ({ session: { user: { id: 'u1' } }, loading: false }),
}))
vi.mock('@/features/household/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/household/api')>()),
  useMyHousehold: () => ({
    household: { id: 'h1', name: 'ঘর', ownerId: 'u1', ledgerId: 'l1' },
    role: 'partner',
    isLoading: false,
  }),
}))

describe('App', () => {
  it('sends / to the household ledger, which renders the app name in Bangla', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByText('বরকত বাজেট')).toBeInTheDocument()
  })
})
