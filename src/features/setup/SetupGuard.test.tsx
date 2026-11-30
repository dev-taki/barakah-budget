import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import SetupGuard from './SetupGuard'

function renderGuard() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <SetupGuard>
          <p>the app</p>
        </SetupGuard>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function probeReturns(result: { error: { code: string } | null }) {
  const limit = vi.fn().mockResolvedValue(result)
  vi.spyOn(supabase, 'from').mockReturnValue({ select: () => ({ limit }) } as never)
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('SetupGuard', () => {
  it('shows the setup notice when the Supabase env is missing', () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    renderGuard()
    expect(screen.getByRole('link', { name: 'সেটআপ পাতায় যান' })).toHaveAttribute('href', '/setup')
    expect(screen.queryByText('the app')).not.toBeInTheDocument()
  })

  it('shows the notice when the API says the profiles table does not exist', async () => {
    probeReturns({ error: { code: 'PGRST205' } })
    renderGuard()
    expect(await screen.findByRole('link', { name: 'সেটআপ পাতায় যান' })).toBeInTheDocument()
  })

  it('renders the app when the schema is there, and when the probe fails for another reason', async () => {
    probeReturns({ error: { code: '42501' } })
    renderGuard()
    await waitFor(() => expect(supabase.from).toHaveBeenCalledWith('profiles'))
    expect(screen.getByText('the app')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'সেটআপ পাতায় যান' })).not.toBeInTheDocument()
  })
})
