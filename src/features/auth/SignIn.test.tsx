import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import SignIn from './SignIn'

vi.mock('./useSession', () => ({ useSession: () => ({ session: null, loading: false }) }))

function renderSignIn() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/signin']}>
        <SignIn />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('SignIn', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('shows the email form by default', () => {
    renderSignIn()
    expect(screen.getByLabelText(/ইমেইল/)).toBeInTheDocument()
  })

  it('shows the phone form when VITE_AUTH_MODE is "phone"', () => {
    vi.stubEnv('VITE_AUTH_MODE', 'phone')
    renderSignIn()
    expect(screen.getByLabelText(/ফোন নম্বর/)).toBeInTheDocument()
  })
})
