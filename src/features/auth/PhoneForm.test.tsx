import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { signInWithPhone, verifyPhoneOtp } from './api'
import PhoneForm from './PhoneForm'

vi.mock('./api', () => ({ signInWithPhone: vi.fn(), verifyPhoneOtp: vi.fn() }))

function renderPhoneForm() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PhoneForm next="/" />
    </QueryClientProvider>,
  )
}

describe('PhoneForm', () => {
  it('shows an error and never calls signInWithPhone for an invalid number', async () => {
    renderPhoneForm()
    await userEvent.type(screen.getByLabelText(/ফোন নম্বর/), '12345')
    await userEvent.click(screen.getByRole('button', { name: /কোড পাঠান/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('সঠিক বাংলাদেশি মোবাইল নম্বর')
    expect(signInWithPhone).not.toHaveBeenCalled()
  })

  it('sends the code for a valid number and advances to the code step', async () => {
    vi.mocked(signInWithPhone).mockResolvedValue(undefined)
    renderPhoneForm()
    await userEvent.type(screen.getByLabelText(/ফোন নম্বর/), '01712345678')
    await userEvent.click(screen.getByRole('button', { name: /কোড পাঠান/ }))
    expect(signInWithPhone).toHaveBeenCalledWith('+8801712345678')
    expect(await screen.findByText(/একটি কোড পাঠিয়েছি/)).toBeInTheDocument()
    expect(screen.getByLabelText(/^কোড$/)).toBeInTheDocument()
  })

  it('shows an error and stays on the code step when verification fails', async () => {
    vi.mocked(signInWithPhone).mockResolvedValue(undefined)
    vi.mocked(verifyPhoneOtp).mockRejectedValue(new Error('bad code'))
    renderPhoneForm()
    await userEvent.type(screen.getByLabelText(/ফোন নম্বর/), '01712345678')
    await userEvent.click(screen.getByRole('button', { name: /কোড পাঠান/ }))
    await userEvent.type(await screen.findByLabelText(/^কোড$/), '000000')
    await userEvent.click(screen.getByRole('button', { name: /যাচাই করুন/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('কোডটি মিলছে না')
    expect(screen.getByLabelText(/^কোড$/)).toBeInTheDocument()
  })

  it('change number returns to the phone step', async () => {
    vi.mocked(signInWithPhone).mockResolvedValue(undefined)
    renderPhoneForm()
    await userEvent.type(screen.getByLabelText(/ফোন নম্বর/), '01712345678')
    await userEvent.click(screen.getByRole('button', { name: /কোড পাঠান/ }))
    await userEvent.click(await screen.findByRole('button', { name: /নম্বর পরিবর্তন/ }))
    expect(screen.getByLabelText(/ফোন নম্বর/)).toBeInTheDocument()
  })

  it('resend calls signInWithPhone again without leaving the code step', async () => {
    vi.mocked(signInWithPhone).mockResolvedValue(undefined)
    renderPhoneForm()
    await userEvent.type(screen.getByLabelText(/ফোন নম্বর/), '01712345678')
    await userEvent.click(screen.getByRole('button', { name: /কোড পাঠান/ }))
    await userEvent.click(await screen.findByRole('button', { name: /আবার কোড পাঠান/ }))
    expect(signInWithPhone).toHaveBeenCalledTimes(2)
    expect(screen.getByLabelText(/^কোড$/)).toBeInTheDocument()
  })

  it('normalizes a code typed in Bangla digits before verifying', async () => {
    vi.mocked(signInWithPhone).mockResolvedValue(undefined)
    vi.mocked(verifyPhoneOtp).mockResolvedValue(undefined)
    renderPhoneForm()
    await userEvent.type(screen.getByLabelText(/ফোন নম্বর/), '01712345678')
    await userEvent.click(screen.getByRole('button', { name: /কোড পাঠান/ }))
    await userEvent.type(await screen.findByLabelText(/^কোড$/), '০০০০০০')
    await userEvent.click(screen.getByRole('button', { name: /যাচাই করুন/ }))
    expect(verifyPhoneOtp).toHaveBeenCalledWith('+8801712345678', '000000')
  })

  it('shows an error when resend fails, without leaving the code step', async () => {
    vi.mocked(signInWithPhone).mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('rate limited'))
    renderPhoneForm()
    await userEvent.type(screen.getByLabelText(/ফোন নম্বর/), '01712345678')
    await userEvent.click(screen.getByRole('button', { name: /কোড পাঠান/ }))
    await userEvent.click(await screen.findByRole('button', { name: /আবার কোড পাঠান/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('কোড পাঠানো গেল না')
    expect(screen.getByLabelText(/^কোড$/)).toBeInTheDocument()
  })

  it('clears the previous verify error after changing number and sending a new code', async () => {
    vi.mocked(signInWithPhone).mockResolvedValue(undefined)
    vi.mocked(verifyPhoneOtp).mockRejectedValue(new Error('bad code'))
    renderPhoneForm()
    await userEvent.type(screen.getByLabelText(/ফোন নম্বর/), '01712345678')
    await userEvent.click(screen.getByRole('button', { name: /কোড পাঠান/ }))
    await userEvent.type(await screen.findByLabelText(/^কোড$/), '000000')
    await userEvent.click(screen.getByRole('button', { name: /যাচাই করুন/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('কোডটি মিলছে না')

    await userEvent.click(screen.getByRole('button', { name: /নম্বর পরিবর্তন/ }))
    await userEvent.type(screen.getByLabelText(/ফোন নম্বর/), '01812345678')
    await userEvent.click(screen.getByRole('button', { name: /কোড পাঠান/ }))
    await screen.findByLabelText(/^কোড$/)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
