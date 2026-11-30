import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import IncomeEditor from './IncomeEditor'

const ctx = vi.hoisted(() => ({ value: { kind: 'personal', ledgerId: 'L1', month: '2026-11-01', canWrite: true } }))
vi.mock('./context', () => ({ useLedgerContext: () => ctx.value }))
vi.mock('./api', () => ({
  useLedgerStatus: () => ({
    lines: [],
    input: { incomeLines: [], transfersIn: [], transfersOut: [], plannedTotals: [], expenses: [], savingGoal: 1000 },
    suggestedGoal: null,
  }),
  useIncomeActions: () => ({ add: {}, update: {}, remove: {}, setGoal: {} }),
}))

describe('IncomeEditor', () => {
  it('drops an unsaved saving-goal draft when the month or the ledger changes', async () => {
    const { rerender } = render(<IncomeEditor />)
    const goal = () => screen.getByLabelText('জমানোর লক্ষ্য')
    await userEvent.clear(goal())
    await userEvent.type(goal(), '9000')
    expect(goal()).toHaveValue('9000')

    ctx.value = { ...ctx.value, month: '2026-12-01' }
    rerender(<IncomeEditor />)
    expect(goal()).toHaveValue('1000')

    await userEvent.type(screen.getByRole('textbox', { name: 'আয়ের নাম' }), 'বেতন')
    ctx.value = { ...ctx.value, ledgerId: 'L2' }
    rerender(<IncomeEditor />)
    expect(screen.getByRole('textbox', { name: 'আয়ের নাম' })).toHaveValue('')
    expect(goal()).toHaveValue('1000')
  })
})
