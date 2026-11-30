import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SAVINGS_SOURCES } from '@/domain/sources'
import i18n from '@/i18n'
import SavingsPage from './SavingsPage'
import * as api from './api'

const ctx = vi.hoisted(() => ({ value: { kind: 'personal', ledgerId: 'L', month: '2026-11-01', canWrite: true } }))
vi.mock('@/features/ledger/context', () => ({ useLedgerContext: () => ctx.value }))

const setSplits = vi.fn().mockResolvedValue(undefined)
const addFamily = vi.fn().mockResolvedValue('fam')
const idle = { mutateAsync: vi.fn().mockResolvedValue(undefined) }
vi.mock('./api', () => ({
  useSectors: vi.fn(),
  useAverageSpent: () => ({ data: 20000 }),
  useSectorActions: () => ({ addCustom: idle, addFamily: { mutateAsync: addFamily }, update: idle, setSplits: { mutateAsync: setSplits }, remove: idle, withdraw: idle, move: idle }),
}))

const s = (id: string, kind: string, name: string, splitPercent: number | null, balance = 0, targetAmount: number | null = null) => ({
  id, kind, name, splitPercent, balance, targetAmount, sort: 0,
})
function setup(canWrite: boolean, extra: ReturnType<typeof s>[] = []) {
  ctx.value = { kind: 'personal', ledgerId: 'L', month: '2026-11-01', canWrite }
  vi.mocked(api.useSectors).mockReturnValue({
    data: [
      s('em', 'emergency', 'জরুরি তহবিল', 40, 30000, 60000),
      s('sa', 'sadaqah', 'সদকা', 10),
      s('in', 'investment', 'হালাল বিনিয়োগ', 30),
      s('go', 'goal', 'লক্ষ্য', 20),
      s('un', 'unallocated', 'অবণ্টিত', null, 500),
      ...extra,
    ],
    isPending: false,
    isError: false,
  } as never)
  render(<SavingsPage />)
}

describe('SavingsPage', () => {
  it('shows balances, target progress, and labels every split percentage as a suggestion', () => {
    setup(true)
    expect(screen.getByRole('progressbar', { name: 'জরুরি তহবিল' })).toHaveAttribute('aria-valuenow', '50')
    const labelled = screen.getAllByText(/ভাগ .*পরামর্শ, শরয়ি বিধান নয়/)
    expect(labelled).toHaveLength(4)
  })

  it('shows the 3 to 6 month emergency range as a suggestion', () => {
    setup(true)
    expect(screen.getByText(/৩ থেকে ৬ মাসের খরচ/)).toHaveTextContent('৬০,০০০')
  })

  it('is read-only for a viewer', () => {
    setup(false)
    expect(screen.queryByRole('button', { name: 'ভাগ বদলান' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'তোলা লিখে রাখুন' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'খাত যোগ করুন' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'সুন্নাহ টেমপ্লেট' })).toBeInTheDocument()
  })

  it('shows the Sunnah template with its citation and changes nothing until confirmed', async () => {
    setSplits.mockClear()
    setup(true)
    await userEvent.click(screen.getByRole('button', { name: 'সুন্নাহ টেমপ্লেট' }))
    expect(screen.getByText(SAVINGS_SOURCES.sunnahThird.citation)).toBeInTheDocument()
    expect(SAVINGS_SOURCES.sunnahThird.citation).toContain('Muslim 2984')
    await userEvent.click(screen.getByRole('button', { name: 'আমার ভাগে প্রয়োগ করুন' }))
    expect(setSplits).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'হ্যাঁ, বদলান' }))
    expect(setSplits).toHaveBeenCalledTimes(1)
    const splits = setSplits.mock.calls[0][0] as { id: string; percent: number }[]
    expect(splits.find((x) => x.id === 'sa')?.percent).toBe(33.33)
    expect(splits.find((x) => x.id === 'in')?.percent).toBe(33.34)
    expect(splits.find((x) => x.id === 'em')?.percent).toBe(0)
    expect(splits.find((x) => x.id === 'fam')?.percent).toBe(33.33)
  })

  it('reuses the family sector by its kind, even after it was renamed', async () => {
    setSplits.mockClear()
    addFamily.mockClear()
    setup(true, [s('fam2', 'family', 'আমাদের পরিবার', null)])
    await userEvent.click(screen.getByRole('button', { name: 'সুন্নাহ টেমপ্লেট' }))
    await userEvent.click(screen.getByRole('button', { name: 'আমার ভাগে প্রয়োগ করুন' }))
    await userEvent.click(screen.getByRole('button', { name: 'হ্যাঁ, বদলান' }))
    expect(addFamily).not.toHaveBeenCalled()
    const splits = setSplits.mock.calls[0][0] as { id: string; percent: number }[]
    expect(splits.find((x) => x.id === 'fam2')?.percent).toBe(33.33)
  })

  it('shows default sector names in the reader\'s language, and a renamed one as typed', async () => {
    await i18n.changeLanguage('en')
    try {
      setup(false, [s('fam', 'family', 'পরিবার', null), s('hj', 'custom', 'হজ', null)])
      expect(screen.getByText('Emergency fund')).toBeInTheDocument()
      expect(screen.getByText('Unallocated')).toBeInTheDocument()
      expect(screen.getByText('Family')).toBeInTheDocument()
      expect(screen.getByText('হজ')).toBeInTheDocument()
      expect(screen.queryByText('জরুরি তহবিল')).not.toBeInTheDocument()
    } finally {
      await i18n.changeLanguage('bn')
    }
  })

  it('blocks a split whose total passes 100%, live', async () => {
    setup(true)
    await userEvent.click(screen.getByRole('button', { name: 'ভাগ বদলান' }))
    const em = screen.getByLabelText('জরুরি তহবিল (শতাংশ)')
    await userEvent.clear(em)
    await userEvent.type(em, '60')
    expect(screen.getByRole('alert')).toHaveTextContent('১০০%-এর বেশি')
    expect(screen.getByRole('button', { name: 'সংরক্ষণ' })).toBeDisabled()
  })

  it('saves a fixed amount for a sector and percents for the others in one call', async () => {
    setSplits.mockClear()
    setup(true)
    await userEvent.click(screen.getByRole('button', { name: 'ভাগ বদলান' }))
    await userEvent.selectOptions(screen.getByRole('combobox', { name: /^জরুরি তহবিল:/ }), 'amount')
    const em = screen.getByLabelText('জরুরি তহবিল (টাকা)')
    await userEvent.clear(em)
    await userEvent.type(em, '3000')
    expect(screen.getByText(/নির্দিষ্ট টাকা মোট/)).toHaveTextContent('৩,০০০')
    await userEvent.click(screen.getByRole('button', { name: 'সংরক্ষণ' }))
    const splits = setSplits.mock.calls[0][0] as { id: string; percent: number | null; amount: number | null }[]
    expect(splits.find((x) => x.id === 'em')).toEqual({ id: 'em', percent: null, amount: 3000 })
    expect(splits.find((x) => x.id === 'sa')).toEqual({ id: 'sa', percent: 10, amount: null })
  })
})
