import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { parseAmount } from '@/domain/amount'
import { percentTotal } from '@/domain/savings'
import type { Sector } from './api'

const MAX_PERCENT = 100

/** Edits the monthly split. The total must stay within 100%; the rest goes to Unallocated. */
export default function SplitEditor({
  sectors,
  onSave,
  onCancel,
}: {
  sectors: Sector[]
  onSave: (splits: { id: string; percent: number | null }[]) => Promise<void>
  onCancel: () => void
}) {
  const { t, i18n } = useTranslation()
  const pct = (n: number) => `${new Intl.NumberFormat(i18n.language === 'en' ? 'en-BD' : 'bn-BD', { maximumFractionDigits: 2 }).format(n)}%`
  const editable = sectors.filter((s) => s.kind !== 'unallocated')
  const [fields, setFields] = useState(() =>
    Object.fromEntries(editable.map((s) => [s.id, s.splitPercent == null ? '' : String(s.splitPercent)])),
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const values = editable.map((s) => {
    const text = (fields[s.id] ?? '').trim()
    if (text === '') return { id: s.id, percent: null as number | null, valid: true }
    const r = parseAmount(text)
    return { id: s.id, percent: r.ok ? r.value : null, valid: r.ok && r.value <= MAX_PERCENT }
  })
  const invalid = values.some((v) => !v.valid)
  const total = percentTotal(values.map((v) => v.percent ?? 0))
  const over = total > MAX_PERCENT

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await onSave(values.map((v) => ({ id: v.id, percent: v.percent })))
      onCancel()
    } catch {
      setError(t('savings.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label={t('savings.splitsTitle')} className="space-y-3 rounded-lg border border-border p-3">
      <h3 className="font-semibold">{t('savings.splitsTitle')}</h3>
      <p className="text-sm text-muted-foreground">{t('savings.suggestionNote')}</p>
      {editable.map((s) => (
        <div key={s.id} className="space-y-1">
          <label htmlFor={`split-${s.id}`} className="text-sm font-medium">
            {t('savings.splitField', { name: s.name })}
          </label>
          <Input
            id={`split-${s.id}`}
            inputMode="decimal"
            value={fields[s.id] ?? ''}
            onChange={(e) => setFields({ ...fields, [s.id]: e.target.value })}
          />
        </div>
      ))}
      <p role="status" className="text-sm font-medium">
        {t('savings.splitTotal', { percent: pct(total) })}
      </p>
      {!over && !invalid && total < MAX_PERCENT && (
        <p className="text-sm text-muted-foreground">{t('savings.splitRest', { percent: pct(MAX_PERCENT - total) })}</p>
      )}
      {!over && !invalid && total === MAX_PERCENT && <p className="text-sm text-muted-foreground">{t('savings.splitFull')}</p>}
      {over && <p role="alert">{t('savings.splitOver')}</p>}
      {invalid && <p role="alert">{t('savings.splitInvalid')}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-2">
        <Button onClick={() => void save()} disabled={busy || over || invalid}>
          {t('savings.save')}
        </Button>
        <Button variant="outline" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </div>
    </section>
  )
}
