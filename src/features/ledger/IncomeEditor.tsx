import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatTaka, parseAmount } from '@/domain/amount'
import { useIncomeActions, useLedgerStatus, type IncomeLine } from './api'
import { useLedgerContext } from './context'
import type { IncomeKind } from './month'

function amountText(n: number): string {
  return String(n)
}

function LineRow({
  line,
  canWrite,
  onSave,
  onDelete,
}: {
  line: IncomeLine
  canWrite: boolean
  onSave: (l: IncomeLine) => Promise<void>
  onDelete: (id: string) => void
}) {
  const { t } = useTranslation()
  const [label, setLabel] = useState(line.label)
  const [amount, setAmount] = useState(amountText(line.amount))
  const [kind, setKind] = useState<IncomeKind>(line.kind)
  const [error, setError] = useState<string | null>(null)
  const dirty = label !== line.label || amount !== amountText(line.amount) || kind !== line.kind

  async function save() {
    const parsed = parseAmount(amount)
    if (!label.trim()) return setError(t('income.needLabel'))
    if (!parsed.ok) return setError(t('income.invalidAmount'))
    setError(null)
    try {
      await onSave({ ...line, label: label.trim(), amount: parsed.value, kind })
    } catch {
      setError(t('income.saveFailed'))
    }
  }

  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border p-3">
      <div className="flex gap-2">
        <Input aria-label={t('income.labelField')} value={label} disabled={!canWrite} onChange={(e) => setLabel(e.target.value)} />
        <Input
          aria-label={t('income.amountField')}
          inputMode="decimal"
          className="w-32"
          value={amount}
          disabled={!canWrite}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <KindToggle value={kind} disabled={!canWrite} onChange={setKind} />
        {canWrite && (
          <>
            {dirty && <Button onClick={() => void save()}>{t('income.save')}</Button>}
            <Button variant="ghost" onClick={() => onDelete(line.id)}>
              {t('income.delete')}
            </Button>
          </>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </li>
  )
}

function KindToggle({ value, disabled, onChange }: { value: IncomeKind; disabled?: boolean; onChange: (k: IncomeKind) => void }) {
  const { t } = useTranslation()
  return (
    <div role="group" aria-label={t('income.kindField')} className="flex gap-1">
      {(['exact', 'average'] as const).map((k) => (
        <Button
          key={k}
          variant={value === k ? 'default' : 'outline'}
          aria-pressed={value === k}
          disabled={disabled}
          onClick={() => onChange(k)}
        >
          {t(`income.${k}`)}
        </Button>
      ))}
    </div>
  )
}

/**
 * Unsaved drafts (the new income line and the saving-goal draft) belong to one ledger and month: switching either starts a fresh form,
 * the same way ExpenseForm is keyed.
 */
export default function IncomeEditor() {
  const { ledgerId, month } = useLedgerContext()
  return <IncomeEditorView key={`${ledgerId}:${month}`} />
}

function IncomeEditorView() {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'en' ? 'en' : 'bn'
  const { ledgerId, month, canWrite } = useLedgerContext()
  const { lines, input, suggestedGoal } = useLedgerStatus(ledgerId, month)
  const actions = useIncomeActions(ledgerId, month)

  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [kind, setKind] = useState<IncomeKind>('exact')
  const [addError, setAddError] = useState<string | null>(null)
  const [goal, setGoal] = useState<string | null>(null)
  const [goalError, setGoalError] = useState<string | null>(null)
  const goalValue = goal ?? amountText(input.savingGoal)

  async function add() {
    const parsed = parseAmount(amount)
    if (!label.trim()) return setAddError(t('income.needLabel'))
    if (!parsed.ok) return setAddError(t('income.invalidAmount'))
    setAddError(null)
    try {
      await actions.add.mutateAsync({ label: label.trim(), amount: parsed.value, kind })
      setLabel('')
      setAmount('')
      setKind('exact')
    } catch {
      setAddError(t('income.saveFailed'))
    }
  }

  async function saveGoal(raw: string) {
    const parsed = parseAmount(raw)
    if (!parsed.ok) return setGoalError(t('income.invalidAmount'))
    setGoalError(null)
    try {
      await actions.setGoal.mutateAsync(parsed.value)
      setGoal(null)
    } catch {
      setGoalError(t('income.saveFailed'))
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t('income.title')}</h2>
        {lines.length === 0 && <p className="text-muted-foreground">{t('income.empty')}</p>}
        <ul className="flex flex-col gap-2">
          {lines.map((l) => (
            <LineRow
              key={`${l.id}:${l.label}:${l.amount}:${l.kind}`}
              line={l}
              canWrite={canWrite}
              onSave={(v) => actions.update.mutateAsync(v)}
              onDelete={(id) => actions.remove.mutate(id)}
            />
          ))}
        </ul>
        {canWrite && (
          <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-3">
            <div className="flex gap-2">
              <Input aria-label={t('income.labelField')} placeholder={t('income.labelPlaceholder')} value={label} onChange={(e) => setLabel(e.target.value)} />
              <Input aria-label={t('income.amountField')} inputMode="decimal" className="w-32" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <KindToggle value={kind} onChange={setKind} />
              <Button onClick={() => void add()}>{t('income.add')}</Button>
            </div>
            {addError && <p role="alert" className="text-sm text-destructive">{addError}</p>}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <label htmlFor="saving-goal" className="text-lg font-semibold">
          {t('income.savingGoal')}
        </label>
        <p className="text-sm text-muted-foreground">{t('income.savingGoalHint')}</p>
        <div className="flex gap-2">
          <Input
            id="saving-goal"
            inputMode="decimal"
            className="w-40"
            value={goalValue}
            disabled={!canWrite}
            onChange={(e) => setGoal(e.target.value)}
          />
          {canWrite && goal !== null && (
            <Button onClick={() => void saveGoal(goal)}>{t('income.saveGoal')}</Button>
          )}
        </div>
        {canWrite && suggestedGoal !== null && suggestedGoal !== input.savingGoal && (
          <div>
            <Button variant="outline" onClick={() => void saveGoal(String(suggestedGoal))}>
              {t('income.suggestion', { amount: formatTaka(suggestedGoal, locale) })}
            </Button>
          </div>
        )}
        {goalError && <p role="alert" className="text-sm text-destructive">{goalError}</p>}
      </section>
    </div>
  )
}
