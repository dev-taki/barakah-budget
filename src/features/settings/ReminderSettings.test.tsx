import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import * as api from './api'
import * as push from './push'
import ReminderSettings from './ReminderSettings'

vi.mock('./api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api')>()),
  useReminderSettings: vi.fn(),
  useSaveReminderSettings: vi.fn(),
}))
vi.mock('./push', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./push')>()),
  pushBlocker: vi.fn(),
  subscribeToPush: vi.fn(),
  unsubscribeFromPush: vi.fn(),
}))

const settings = {
  remindersEnabled: true,
  reminderTime: '21:00',
  timezone: 'Asia/Dhaka',
  reminderEmail: true,
  reminderPush: false,
}
const mutate = vi.fn()

function renderIt() {
  vi.mocked(api.useReminderSettings).mockReturnValue({ data: settings } as never)
  vi.mocked(api.useSaveReminderSettings).mockReturnValue({ mutate, isPending: false, isError: false } as never)
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ReminderSettings />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('ReminderSettings', () => {
  beforeEach(() => {
    mutate.mockReset()
    vi.mocked(push.pushBlocker).mockReturnValue(null)
    vi.mocked(push.subscribeToPush).mockReset()
  })

  it('shows the saved time and Dhaka time zone', () => {
    renderIt()
    expect(screen.getByLabelText('সময়')).toHaveValue('21:00')
    expect(screen.getByLabelText('সময় অঞ্চল')).toHaveValue('Asia/Dhaka')
  })

  it('shows the Home Screen hint and disables push on iOS outside the installed app', () => {
    vi.mocked(push.pushBlocker).mockReturnValue('ios-install')
    renderIt()
    expect(screen.getByText(/Home Screen-এ যোগ করুন/)).toBeInTheDocument()
    expect(screen.getByLabelText('ফোন বা ব্রাউজারে বিজ্ঞপ্তি')).toBeDisabled()
  })

  it('saves the changed time', async () => {
    const user = userEvent.setup()
    renderIt()
    const time = screen.getByLabelText('সময়')
    expect(time).toHaveAttribute('step', '300')
    expect(time).toHaveAttribute('max', '23:50')
    fireEvent.change(time, { target: { value: '20:33' } })
    await user.click(screen.getByRole('button', { name: 'সংরক্ষণ করুন' }))
    expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ reminderTime: '20:30' }), expect.anything())
  })

  it('turns push on only after the subscription succeeds', async () => {
    vi.mocked(push.subscribeToPush).mockRejectedValue(new Error('push-denied'))
    const user = userEvent.setup()
    renderIt()
    await user.click(screen.getByLabelText('ফোন বা ব্রাউজারে বিজ্ঞপ্তি'))
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect(screen.getByLabelText('ফোন বা ব্রাউজারে বিজ্ঞপ্তি')).not.toBeChecked()
  })
})

describe('ReminderSettings email-only note', () => {
  beforeEach(() => {
    vi.mocked(push.pushBlocker).mockReturnValue(null)
    vi.mocked(push.subscribeToPush).mockReset()
  })

  it('explains that email needs the operator\'s setup when email is the only channel', () => {
    renderIt()
    expect(screen.getByText(/Resend/)).toBeInTheDocument()
  })

  it('drops the note once push is on', async () => {
    vi.mocked(push.subscribeToPush).mockResolvedValue(undefined as never)
    const user = userEvent.setup()
    renderIt()
    await user.click(screen.getByLabelText('ফোন বা ব্রাউজারে বিজ্ঞপ্তি'))
    await waitFor(() => expect(screen.queryByText(/Resend/)).not.toBeInTheDocument())
  })

  it('shows no note when email is off', async () => {
    const user = userEvent.setup()
    renderIt()
    await user.click(screen.getByLabelText('ইমেইলে'))
    expect(screen.queryByText(/Resend/)).not.toBeInTheDocument()
  })
})

describe('snapReminderTime', () => {
  it('snaps to five-minute steps and never past 23:50', () => {
    expect(api.snapReminderTime('21:03')).toBe('21:00')
    expect(api.snapReminderTime('21:00')).toBe('21:00')
    expect(api.snapReminderTime('23:59')).toBe('23:50')
    expect(api.snapReminderTime('00:02')).toBe('00:00')
  })
})

describe('timezoneOptions', () => {
  it('always offers Asia/Dhaka and keeps the saved zone', () => {
    const zones = api.timezoneOptions('Pacific/Odd')
    expect(zones).toContain('Asia/Dhaka')
    expect(zones[0]).toBe('Pacific/Odd')
  })
})
