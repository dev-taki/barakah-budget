import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MonthCloseDialog from './MonthCloseDialog'
import type { Sector } from './api'

const sector = (id: string, kind: Sector['kind'], splitPercent: number | null, name = id): Sector => ({
  id, name, kind, splitPercent, splitAmount: null, targetAmount: null, sort: 0, balance: 0,
})
const sectors = [
  sector('em', 'emergency', 40, 'জরুরি তহবিল'),
  sector('sa', 'sadaqah', 10, 'সদকা'),
  sector('in', 'investment', 30, 'হালাল বিনিয়োগ'),
  sector('go', 'goal', 20, 'লক্ষ্য'),
  sector('un', 'unallocated', null, 'অবণ্টিত'),
]

function setup(saved: number) {
  const onSubmit = vi.fn().mockResolvedValue(undefined)
  const onLater = vi.fn()
  render(<MonthCloseDialog month="2026-10-01" saved={saved} sectors={sectors} onSubmit={onSubmit} onLater={onLater} />)
  return { onSubmit, onLater }
}

describe('MonthCloseDialog', () => {
  it('is pre-filled from the split and submits those entries', async () => {
    const { onSubmit } = setup(10001)
    expect(screen.getByLabelText('জরুরি তহবিল')).toHaveValue('4000')
    expect(screen.getByLabelText('অবণ্টিত')).toHaveValue('1')
    expect(screen.getByText(/পরামর্শ, শরয়ি বিধান নয়/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'মাস বন্ধ করুন' }))
    expect(onSubmit).toHaveBeenCalledWith([
      { sectorId: 'em', amount: 4000 },
      { sectorId: 'sa', amount: 1000 },
      { sectorId: 'in', amount: 3000 },
      { sectorId: 'go', amount: 2000 },
      { sectorId: 'un', amount: 1 },
    ])
  })

  it('puts what the user leaves unallocated into the Unallocated sector', async () => {
    const { onSubmit } = setup(1000)
    await userEvent.clear(screen.getByLabelText('জরুরি তহবিল'))
    await userEvent.type(screen.getByLabelText('জরুরি তহবিল'), '100')
    await userEvent.click(screen.getByRole('button', { name: 'মাস বন্ধ করুন' }))
    const entries = onSubmit.mock.calls[0][0] as { sectorId: string; amount: number }[]
    expect(entries.find((e) => e.sectorId === 'un')?.amount).toBe(300)
    expect(entries.reduce((s, e) => s + e.amount, 0)).toBe(1000)
  })

  it('refuses to allocate more than was saved', async () => {
    setup(1000)
    await userEvent.clear(screen.getByLabelText('জরুরি তহবিল'))
    await userEvent.type(screen.getByLabelText('জরুরি তহবিল'), '900')
    expect(screen.getByRole('alert')).toHaveTextContent('বেশি ভাগ')
    expect(screen.getByRole('button', { name: 'মাস বন্ধ করুন' })).toBeDisabled()
  })

  it('lets a month with nothing saved be closed with no entries', async () => {
    const { onSubmit } = setup(-200)
    expect(screen.getByText(/কোনো ব্যাপার নেই/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'মাস বন্ধ করুন' }))
    expect(onSubmit).toHaveBeenCalledWith([])
  })

  it('"later" closes nothing', async () => {
    const { onSubmit, onLater } = setup(1000)
    await userEvent.click(screen.getByRole('button', { name: 'পরে করব' }))
    expect(onLater).toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('shows a specific message when the server says the month has not ended', async () => {
    const onSubmit = vi.fn().mockRejectedValue({ code: '22023' })
    render(<MonthCloseDialog month="2026-10-01" saved={1000} sectors={sectors} onSubmit={onSubmit} onLater={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'মাস বন্ধ করুন' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('এখনো শেষ হয়নি')
  })
})
