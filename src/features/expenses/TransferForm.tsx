import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { parseAmount } from '@/domain/amount'
import { defaultEntryDate } from './date'
import { cn } from '@/lib/utils'
import type { TransferDraft } from './api'

type Direction = 'toHousehold' | 'toPersonal'

export default function TransferForm({
  personalLedgerId,
  householdLedgerId,
  timezone,
  month,
  now,
  onSave,
}: {
  personalLedgerId: string
  householdLedgerId: string
  timezone: string
  /** The viewed month; a date default outside the current month is its first day. */
  month?: string
  now?: Date
  onSave: (d: TransferDraft) => Promise<void>
}) {
  const { t } = useTranslation()
  const [direction, setDirection] = useState<Direction>('toHousehold')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(() => defaultEntryDate(now ?? new Date(), timezone, month))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (busy) return
    const a = parseAmount(amount)
    if (!a.ok) return setError(t('transfer.invalidAmount'))
    if (a.value <= 0) return setError(t('transfer.zeroAmount'))
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError(t('transfer.invalidDate'))
    setError(null)
    setBusy(true)
    try {
      await onSave({
        fromLedgerId: direction === 'toHousehold' ? personalLedgerId : householdLedgerId,
        toLedgerId: direction === 'toHousehold' ? householdLedgerId : personalLedgerId,
        amount: a.value,
        transferredOn: date,
      })
      setAmount('')
      setDate(defaultEntryDate(now ?? new Date(), timezone, month))
    } catch {
      setError(t('transfer.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  const choices: { key: Direction; label: string }[] = [
    { key: 'toHousehold', label: t('transfer.personalToHousehold') },
    { key: 'toPersonal', label: t('transfer.householdToPersonal') },
  ]

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-3">
      <h3 className="text-sm font-semibold text-muted-foreground">{t('transfer.title')}</h3>
      <div role="group" aria-label={t('transfer.directionField')} className="flex flex-wrap gap-2">
        {choices.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={direction === c.key}
            onClick={() => setDirection(c.key)}
            className={cn(
              'min-h-11 rounded-lg px-3 text-sm font-medium',
              direction === c.key ? 'bg-primary text-primary-foreground' : 'bg-muted',
            )}
          >
            {c.label}
          </button>
        ))}
      </div>
      <Input aria-label={t('transfer.amountField')} inputMode="decimal" placeholder="৳" value={amount} onChange={(e) => setAmount(e.target.value)} />
      <Input type="date" aria-label={t('transfer.dateField')} value={date} onChange={(e) => setDate(e.target.value)} />
      <p className="text-xs text-muted-foreground">{t('transfer.hint')}</p>
      <Button disabled={busy} onClick={() => void submit()}>
        {t('transfer.send')}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
