import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { StatusInput } from '@/domain/status'
import ExpenseForm from './ExpenseForm'

vi.mock('@/features/plan/api', () => ({
  useVerdict: () => ({ data: null, isPending: false }),
  saveVerdict: vi.fn(),
}))

const input: StatusInput = {
  incomeLines: [10000],
  transfersIn: [],
  transfersOut: [],
  plannedTotals: [],
  expenses: [],
  savingGoal: 0,
}
const planItems = [{ id: 'P1', name: 'চাল', tier: 'necessity' as const }]

function setup(over: { now?: Date; timezone?: string } = {}) {
  const onSave = vi.fn().mockResolvedValue(undefined)
  const user = userEvent.setup()
  render(
    <ExpenseForm
      ledgerId="L1"
      input={input}
      statusLoading={false}
      planItems={planItems}
      timezone={over.timezone ?? 'Asia/Dhaka'}
      now={over.now ?? new Date('2026-11-30T17:30:00Z')}
      onSave={onSave}
    />,
  )
  return { onSave, user }
}

describe('ExpenseForm', () => {
  it('defaults the date to the Dhaka local date', () => {
    setup()
    expect(screen.getByLabelText('তারিখ')).toHaveValue('2026-11-30')
  })

  it('uses the profile timezone for the default date', () => {
    // 20:00Z on 30 Nov is already 1 Dec in Dhaka (UTC+6) but still 30 Nov in UTC.
    setup({ now: new Date('2026-11-30T20:00:00Z'), timezone: 'Asia/Dhaka' })
    expect(screen.getByLabelText('তারিখ')).toHaveValue('2026-12-01')
  })

  it('saves a linked plan item with its tier and no dialog', async () => {
    const { onSave, user } = setup()
    await user.type(screen.getByLabelText('টাকার পরিমাণ'), '500')
    await user.type(screen.getByLabelText('জিনিসের নাম'), 'চাল')
    await user.selectOptions(screen.getByLabelText('পরিকল্পনার জিনিস'), 'P1')
    await user.click(screen.getByRole('button', { name: 'bKash' }))
    await user.click(screen.getByRole('button', { name: 'খরচ যোগ করুন' }))
    expect(screen.queryByText('কেনার আগে একটু ভেবে নিই')).not.toBeInTheDocument()
    expect(onSave).toHaveBeenCalledWith({
      spentOn: '2026-11-30',
      name: 'চাল',
      itemKey: 'চাল',
      amount: 500,
      paymentMethod: 'bkash',
      planItemId: 'P1',
      tier: 'necessity',
    })
  })

  it('opens the classify dialog for an unlinked new item', async () => {
    const { onSave, user } = setup()
    await user.type(screen.getByLabelText('টাকার পরিমাণ'), '200')
    await user.type(screen.getByLabelText('জিনিসের নাম'), 'হেডফোন')
    await user.click(screen.getByRole('button', { name: 'খরচ যোগ করুন' }))
    expect(screen.getByText('কেনার আগে একটু ভেবে নিই')).toBeInTheDocument()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('rejects ৳০ with the zero-amount message', async () => {
    const { onSave, user } = setup()
    await user.type(screen.getByLabelText('টাকার পরিমাণ'), '৳০')
    await user.type(screen.getByLabelText('জিনিসের নাম'), 'চাল')
    await user.click(screen.getByRole('button', { name: 'খরচ যোগ করুন' }))
    expect(screen.getByRole('alert')).toHaveTextContent('টাকার পরিমাণ শূন্যের বেশি হতে হবে')
    expect(onSave).not.toHaveBeenCalled()
  })
})
