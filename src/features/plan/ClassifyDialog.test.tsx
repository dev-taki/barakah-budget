import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QUESTION_SOURCES } from '@/domain/sources'
import type { StatusInput } from '@/domain/status'
import { saveVerdict, useVerdict } from './api'
import ClassifyDialog from './ClassifyDialog'

vi.mock('./api', () => ({
  useVerdict: vi.fn(),
  saveVerdict: vi.fn(),
}))

// income 10000, goal 1000, planned 7000 → plannedLeft 2000, availableNow 9000
const input: StatusInput = {
  incomeLines: [10000],
  transfersIn: [],
  transfersOut: [],
  plannedTotals: [7000],
  expenses: [],
  savingGoal: 1000,
}

function setup(over: { itemName?: string; itemTotal?: number; verdict?: unknown; kind?: 'plan' | 'expense' } = {}) {
  vi.mocked(useVerdict).mockReturnValue({ data: over.verdict ?? null, isPending: false } as never)
  vi.mocked(saveVerdict).mockResolvedValue(undefined)
  const onDone = vi.fn()
  const user = userEvent.setup()
  render(
    <ClassifyDialog
      {...(over.kind ? { kind: over.kind } : {})}
      ledgerId="L1"
      itemName={over.itemName ?? 'হেডফোন'}
      itemTotal={over.itemTotal ?? 3500}
      input={input}
      onDone={onDone}
      onCancel={() => {}}
    />,
  )
  return { onDone, user }
}

const yes = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'হ্যাঁ' }))
const no = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'না' }))

async function answerWant(user: ReturnType<typeof userEvent.setup>) {
  await yes(user)
  await no(user)
  await no(user)
  await no(user)
}

describe('ClassifyDialog', () => {
  beforeEach(() => {
    vi.mocked(saveVerdict).mockReset()
    vi.mocked(useVerdict).mockReset()
  })

  it('classifies a want, shows both checks, warns without blocking', async () => {
    const { user, onDone } = setup()
    await answerWant(user)
    expect(screen.getByText('শখের')).toBeInTheDocument()
    expect(screen.getByText('দুইবার কেনার সামর্থ্য নেই')).toBeInTheDocument()
    expect(screen.getByText('আপনার নিজের নিয়ম')).toBeInTheDocument()
    expect(screen.getByText('এখনই পুরো টাকা আছে')).toBeInTheDocument()
    const confirm = screen.getByRole('button', { name: 'নিশ্চিত করুন' })
    expect(confirm).toBeEnabled()
    await user.click(confirm)
    expect(saveVerdict).toHaveBeenCalledWith('L1', 'হেডফোন', expect.objectContaining({ tier: 'want' }))
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({ tier: 'want', excess: false, answers: { halal: true, risk: false, hardship: false, excess: false } }),
    )
  })

  it('shows what is left after adding', async () => {
    const { user } = setup()
    await answerWant(user)
    expect(screen.getByText('যোগ করলে বাকি থাকবে ৳-১,৫০০')).toBeInTheDocument()
  })

  it('for an expense shows what can still be spent, not the plan remainder', async () => {
    const { user } = setup({ kind: 'expense' })
    await answerWant(user)
    // availableNow 9000 - 3500
    expect(screen.getByText('খরচ করলে এখন খরচ করা যাবে ৳৫,৫০০')).toBeInTheDocument()
    expect(screen.queryByText(/যোগ করলে বাকি থাকবে/)).not.toBeInTheDocument()
  })

  it('answers a non-halal item gently and does not classify', async () => {
    const { user, onDone } = setup()
    await no(user)
    expect(screen.getByText(/হালাল নয়/)).toBeInTheDocument()
    expect(screen.queryByText('শখের')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'নিশ্চিত করুন' })).not.toBeInTheDocument()
    expect(onDone).not.toHaveBeenCalled()
  })

  it('needs a reason to override the verdict', async () => {
    const { user, onDone } = setup()
    await answerWant(user)
    await user.click(screen.getByRole('button', { name: 'রায় বদলান' }))
    const confirm = screen.getByRole('button', { name: 'নিশ্চিত করুন' })
    expect(confirm).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'প্রয়োজনীয়' }))
    await user.type(screen.getByLabelText('কারণ লিখুন'), 'অফিসের কাজে লাগে')
    expect(confirm).toBeEnabled()
    await user.click(confirm)
    expect(onDone).toHaveBeenCalledWith(
      expect.objectContaining({ tier: 'need', overrideReason: 'অফিসের কাজে লাগে' }),
    )
  })

  it('does not accept a blank reason', async () => {
    const { user } = setup()
    await answerWant(user)
    await user.click(screen.getByRole('button', { name: 'রায় বদলান' }))
    await user.type(screen.getByLabelText('কারণ লিখুন'), '   ')
    expect(screen.getByRole('button', { name: 'নিশ্চিত করুন' })).toBeDisabled()
  })

  it('reuses a stored verdict for the normalised name without asking', async () => {
    setup({
      itemName: ' চাল ',
      itemTotal: 800,
      verdict: { tier: 'necessity', answers: { halal: true, risk: true, excess: false } },
    })
    expect(vi.mocked(useVerdict)).toHaveBeenCalledWith('L1', 'চাল')
    expect(screen.queryByRole('button', { name: 'হ্যাঁ' })).not.toBeInTheDocument()
    expect(screen.getByText('জরুরি')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'আবার যাচাই করুন' })).toBeInTheDocument()
  })

  it('asks again on request', async () => {
    const { user } = setup({ verdict: { tier: 'necessity', answers: { halal: true, risk: true, excess: false } } })
    await user.click(screen.getByRole('button', { name: 'আবার যাচাই করুন' }))
    expect(screen.getByRole('button', { name: 'হ্যাঁ' })).toBeInTheDocument()
  })

  it('shows the source of the risk question on tap', async () => {
    const { user } = setup()
    await yes(user)
    expect(screen.queryByText(QUESTION_SOURCES.risk.citation!)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'এই প্রশ্নের উৎস' }))
    expect(screen.getByText(QUESTION_SOURCES.risk.citation!)).toBeInTheDocument()
    expect(QUESTION_SOURCES.risk.citation).toMatch(/al-Ghazali.*al-Shatibi/)
  })

  it('labels the afford-twice rule as the user’s own, with no citation', async () => {
    const { user } = setup()
    await answerWant(user)
    await user.click(screen.getByRole('button', { name: 'এই নিয়মের উৎস' }))
    expect(screen.getAllByText(/আপনার নিজের নিয়ম/).length).toBeGreaterThan(1)
  })

  it('shows the al-Shatibi source for the tier on tap', async () => {
    const { user } = setup()
    await answerWant(user)
    await user.click(screen.getByRole('button', { name: 'এই স্তরের উৎস' }))
    expect(screen.getByText(QUESTION_SOURCES.want.citation!)).toBeInTheDocument()
  })
})
