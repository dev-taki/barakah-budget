import { render, screen } from '@testing-library/react'
import MonthCloseGate from './MonthCloseGate'
import * as api from './api'

vi.mock('@/features/ledger/api', () => ({
  useLedgerStatus: vi.fn(() => ({ status: { saved: 1000 }, isLoading: false, isError: false })),
}))
vi.mock('./api', () => ({
  useMonthRows: vi.fn(),
  useClosedMonths: vi.fn(),
  useSectors: vi.fn(),
  useCloseMonth: () => ({ mutateAsync: vi.fn() }),
}))

const sectors = [{ id: 'un', name: 'অবণ্টিত', kind: 'unallocated', splitPercent: null, targetAmount: null, sort: 5, balance: 0 }]
function setup(opts: { months: string[]; closed?: string[]; canWrite?: boolean; current?: string }) {
  vi.mocked(api.useMonthRows).mockReturnValue({ data: opts.months } as never)
  vi.mocked(api.useClosedMonths).mockReturnValue({ data: new Set(opts.closed ?? []) } as never)
  vi.mocked(api.useSectors).mockReturnValue({ data: sectors } as never)
  render(<MonthCloseGate ledgerId="L" currentMonth={opts.current ?? '2026-11-01'} canWrite={opts.canWrite ?? true} />)
}

describe('MonthCloseGate', () => {
  it('opens for a writer when an ended month has no close row', () => {
    setup({ months: ['2026-10-01', '2026-11-01'] })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
  it('never opens for a viewer', () => {
    setup({ months: ['2026-10-01'], canWrite: false })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  it('does not open for the current month alone', () => {
    setup({ months: ['2026-11-01'] })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  it('does not open for a month already closed', () => {
    setup({ months: ['2026-10-01'], closed: ['2026-10-01'] })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
