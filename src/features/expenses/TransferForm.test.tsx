import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TransferForm from './TransferForm'

function setup() {
  const onSave = vi.fn().mockResolvedValue(undefined)
  const user = userEvent.setup()
  render(
    <TransferForm
      personalLedgerId="PERSONAL"
      householdLedgerId="HOUSE"
      timezone="Asia/Dhaka"
      now={new Date('2026-11-30T10:00:00Z')}
      onSave={onSave}
    />,
  )
  return { onSave, user }
}

describe('TransferForm', () => {
  it('rejects ৳০ with the zero message', async () => {
    const { onSave, user } = setup()
    await user.type(screen.getByLabelText('টাকার পরিমাণ'), '৳০')
    await user.click(screen.getByRole('button', { name: 'টাকা সরান' }))
    expect(screen.getByRole('alert')).toHaveTextContent('টাকার পরিমাণ শূন্যের বেশি হতে হবে')
    expect(onSave).not.toHaveBeenCalled()
  })

  it('moves from my account to the household by default', async () => {
    const { onSave, user } = setup()
    await user.type(screen.getByLabelText('টাকার পরিমাণ'), '2000')
    await user.click(screen.getByRole('button', { name: 'টাকা সরান' }))
    expect(onSave).toHaveBeenCalledWith({
      fromLedgerId: 'PERSONAL',
      toLedgerId: 'HOUSE',
      amount: 2000,
      transferredOn: '2026-11-30',
    })
  })

  it('moves from the household to my account when that direction is chosen', async () => {
    const { onSave, user } = setup()
    await user.click(screen.getByRole('button', { name: 'সংসার → আমার হিসাব' }))
    await user.type(screen.getByLabelText('টাকার পরিমাণ'), '500')
    await user.click(screen.getByRole('button', { name: 'টাকা সরান' }))
    expect(onSave).toHaveBeenCalledWith({
      fromLedgerId: 'HOUSE',
      toLedgerId: 'PERSONAL',
      amount: 500,
      transferredOn: '2026-11-30',
    })
  })
})
