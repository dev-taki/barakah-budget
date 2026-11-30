import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { acceptInvite } from './api'
import AcceptInvite from './AcceptInvite'

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  acceptInvite: vi.fn(),
}))

function Home() {
  const l = useLocation()
  return <p data-testid="home">{l.pathname}</p>
}

function setup() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/invite/tok']}>
        <Routes>
          <Route path="/invite/:token" element={<AcceptInvite />} />
          <Route path="/" element={<Home />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AcceptInvite', () => {
  beforeEach(() => {
    vi.mocked(acceptInvite).mockReset()
  })

  it('accepts the token and goes home, replacing the invite URL', async () => {
    vi.mocked(acceptInvite).mockResolvedValue('h1')
    setup()
    expect(await screen.findByTestId('home')).toHaveTextContent('/')
    expect(acceptInvite).toHaveBeenCalledWith('tok')
    expect(acceptInvite).toHaveBeenCalledTimes(1)
  })

  it('explains an invalid or used invite kindly (P0002)', async () => {
    vi.mocked(acceptInvite).mockImplementation(async () => {
      throw Object.assign(new Error('x'), { code: 'P0002' })
    })
    setup()
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('এই লিংকটি আর কাজ করছে না'))
  })
})
