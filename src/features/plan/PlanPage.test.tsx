import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QUESTION_SOURCES } from '@/domain/sources'
import { useLedgerStatus } from '@/features/ledger/api'
import PlanPage from './PlanPage'

vi.mock('@/features/ledger/api', () => ({ useLedgerStatus: vi.fn() }))
vi.mock('@/features/ledger/context', () => ({
  useLedgerContext: () => ({ kind: 'personal', ledgerId: 'L1', month: '2026-11-01', canWrite: true }),
}))
vi.mock('./api', () => ({
  usePlanItems: () => ({ data: [], isPending: false, isError: false }),
  usePlanActions: () => ({ add: {}, update: {}, remove: {} }),
  useVerdict: () => ({ data: null, isPending: false }),
  saveVerdict: vi.fn(),
}))

const empty = { incomeLines: [], transfersIn: [], transfersOut: [], plannedTotals: [], expenses: [], savingGoal: 0 }
const status = (isLoading: boolean) =>
  vi.mocked(useLedgerStatus).mockReturnValue({ input: empty, isLoading } as never)

describe('PlanPage', () => {
  it('disables the check button until the ledger status has loaded', () => {
    status(true)
    render(<PlanPage />)
    expect(screen.getByRole('button', { name: 'যাচাই করে যোগ করুন' })).toBeDisabled()
  })

  it('enables it once loaded', () => {
    status(false)
    render(<PlanPage />)
    expect(screen.getByRole('button', { name: 'যাচাই করে যোগ করুন' })).toBeEnabled()
  })

  it('shows the Sahih Muslim 997 source for the spending order on tap', async () => {
    status(false)
    render(<PlanPage />)
    await userEvent.click(screen.getByRole('button', { name: 'খরচের ক্রমের উৎস' }))
    expect(screen.getByText(QUESTION_SOURCES.order.citation!)).toBeInTheDocument()
    expect(QUESTION_SOURCES.order.citation).toContain('Muslim 997')
  })
})
