import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { createHousehold } from './api'
import Onboarding from './Onboarding'

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  createHousehold: vi.fn(),
}))

function renderOnboarding() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Onboarding />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Onboarding', () => {
  beforeEach(() => {
    vi.mocked(createHousehold).mockReset()
  })

  it('offers the two choices', () => {
    renderOnboarding()
    expect(screen.getByRole('button', { name: 'নতুন সংসার শুরু করুন' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'আমন্ত্রণ লিংক আছে' })).toBeInTheDocument()
  })

  it('creates a household with the typed name', async () => {
    vi.mocked(createHousehold).mockResolvedValue('h1')
    const user = userEvent.setup()
    renderOnboarding()
    await user.click(screen.getByRole('button', { name: 'নতুন সংসার শুরু করুন' }))
    await user.type(screen.getByLabelText('সংসারের নাম'), 'আমাদের সংসার')
    await user.click(screen.getByRole('button', { name: 'সংসার তৈরি করুন' }))
    await waitFor(() => expect(createHousehold).toHaveBeenCalledWith('আমাদের সংসার'))
  })

  it('explains an "already a partner" failure kindly', async () => {
    vi.mocked(createHousehold).mockImplementation(async () => {
      throw Object.assign(new Error('dup'), { code: '23505' })
    })
    const user = userEvent.setup()
    renderOnboarding()
    await user.click(screen.getByRole('button', { name: 'নতুন সংসার শুরু করুন' }))
    await user.type(screen.getByLabelText('সংসারের নাম'), 'ঘর')
    await user.click(screen.getByRole('button', { name: 'সংসার তৈরি করুন' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('সঙ্গী')
  })
})
