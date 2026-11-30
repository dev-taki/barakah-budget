import { render, screen } from '@testing-library/react'
import { useMyHousehold } from '@/features/household/api'
import ExpensesPage from './ExpensesPage'
import { useAuthorNames, useExpenses, useTransfers } from './api'

const ctx = vi.hoisted(() => ({
  value: { kind: 'household', ledgerId: 'HOUSE', month: '2026-11-01', canWrite: true } as {
    kind: string
    ledgerId: string
    month: string
    canWrite: boolean
  },
}))

vi.mock('@/features/ledger/context', () => ({ useLedgerContext: () => ctx.value }))
vi.mock('@/features/household/api', () => ({ useMyHousehold: vi.fn() }))
vi.mock('@/features/ledger/api', () => ({
  useLedgerStatus: () => ({ input: {}, isLoading: false }),
  usePersonalLedgerId: () => ({ data: 'PERSONAL' }),
  useProfile: () => ({ data: { locale: 'bn', timezone: 'Asia/Dhaka' } }),
}))
vi.mock('@/features/plan/api', () => ({
  usePlanItems: () => ({ data: [] }),
  useVerdict: () => ({ data: null, isPending: false }),
  saveVerdict: vi.fn(),
}))
vi.mock('./api', async (orig) => ({
  ...(await orig<typeof import('./api')>()),
  useExpenses: vi.fn(),
  useTransfers: vi.fn(),
  useAuthorNames: vi.fn(),
  useAddExpense: () => ({ mutateAsync: vi.fn() }),
  useAddTransfer: () => ({ mutateAsync: vi.fn() }),
}))

const expense = (id: string, name: string, createdBy: string) => ({
  id,
  spentOn: '2026-11-20',
  name,
  itemKey: name,
  amount: 100,
  paymentMethod: 'cash' as const,
  planItemId: null,
  tier: 'need' as const,
  createdBy,
})

const house = { id: 'H1', name: 'T', ownerId: 'u1', ledgerId: 'HOUSE' }

function setup(
  role: 'partner' | 'viewer' | null,
  canWrite: boolean,
  opts: { kind?: string; ledgerId?: string; partnerHousehold?: typeof house | null } = {},
) {
  ctx.value = { kind: opts.kind ?? 'household', ledgerId: opts.ledgerId ?? 'HOUSE', month: '2026-11-01', canWrite }
  vi.mocked(useMyHousehold).mockReturnValue({
    household: role ? house : null,
    role,
    partnerHousehold: opts.partnerHousehold !== undefined ? opts.partnerHousehold : role === 'partner' ? house : null,
  } as never)
  vi.mocked(useExpenses).mockReturnValue({
    data: [expense('e1', 'চাল', 'u1'), expense('e2', 'ডাল', 'u2')],
    isPending: false,
    isError: false,
  } as never)
  vi.mocked(useTransfers).mockReturnValue({ data: [] } as never)
  vi.mocked(useAuthorNames).mockReturnValue({
    data: new Map([
      ['u1', { displayName: 'আপু', isMember: true }],
      ['u2', { displayName: 'ভাই', isMember: false }],
    ]),
    isPending: false,
  } as never)
  render(<ExpensesPage />)
}

describe('ExpensesPage', () => {
  it('lists the month expenses with who logged each, including a departed member', () => {
    setup('partner', true)
    expect(screen.getByText('চাল')).toBeInTheDocument()
    expect(screen.getByText(/লিখেছেন আপু/)).toBeInTheDocument()
    expect(screen.getByText(/লিখেছেন ভাই \(সাবেক সদস্য\)/)).toBeInTheDocument()
  })

  it('shows the add form and the transfer form to a partner', () => {
    setup('partner', true)
    expect(screen.getByRole('button', { name: 'খরচ যোগ করুন' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'টাকা সরান' })).toBeInTheDocument()
  })

  it('hides both forms from a viewer but still lists the expenses', () => {
    setup('viewer', false)
    expect(screen.queryByRole('button', { name: 'খরচ যোগ করুন' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'টাকা সরান' })).not.toBeInTheDocument()
    expect(screen.getByText('ডাল')).toBeInTheDocument()
  })

  it('offers no transfer on the personal ledger without a household', () => {
    setup(null, true, { kind: 'personal', ledgerId: 'PERSONAL' })
    expect(screen.getByRole('button', { name: 'খরচ যোগ করুন' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'টাকা সরান' })).not.toBeInTheDocument()
  })

  it('offers no transfer while a partner views another household', () => {
    const own = { id: 'H2', name: 'Own', ownerId: 'u1', ledgerId: 'OWN' }
    setup('viewer', false, { partnerHousehold: own })
    expect(screen.queryByRole('button', { name: 'টাকা সরান' })).not.toBeInTheDocument()
  })
})
