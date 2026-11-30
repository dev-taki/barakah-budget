import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatTaka, parseAmount } from '@/domain/amount'
import { addMoney, percentTotal } from '@/domain/savings'
import type { Sector, SplitDraft } from './api'
import { useSectorName } from './sectorName'

const MAX_PERCENT = 100
type Mode = 'percent' | 'amount'

/**
 * Edits the monthly split: each sector takes a percent or a fixed amount. Fixed amounts are set
 * aside first, percents share the rest, and the percent total must stay within 100%.
 */
export default function SplitEditor({
  sectors,
  onSave,
  onCancel,
}: {
  sectors: Sector[]
  onSave: (splits: SplitDraft[]) => Promise<void>
  onCancel: () => void
}) {
  const { t, i18n } = useTranslation()
  const sectorName = useSectorName()
  const locale = i18n.language === 'en' ? 'en' : 'bn'
  const pct = (n: number) => `${new Intl.NumberFormat(locale === 'en' ? 'en-BD' : 'bn-BD', { maximumFractionDigits: 2 }).format(n)}%`
  const editable = sectors.filter((s) => s.kind !== 'unallocated')
  const [modes, setModes] = useState<Record<string, Mode>>(() =>
    Object.fromEntries(editable.map((s) => [s.id, s.splitAmount != null ? 'amount' : 'percent'])),
  )
  const [fields, setFields] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      editable.map((s) => [s.id, s.splitAmount != null ? String(s.splitAmount) : s.splitPercent == null ? '' : String(s.splitPercent)]),
    ),
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const values = editable.map((s) => {
    const mode = modes[s.id] ?? 'percent'
    const text = (fields[s.id] ?? '').trim()
    if (text === '') return { id: s.id, mode, value: null as number | null, valid: true }
    const r = parseAmount(text)
    return { id: s.id, mode, value: r.ok ? r.value : null, valid: r.ok && (mode === 'amount' || r.value <= MAX_PERCENT) }
  })
  const invalid = values.some((v) => !v.valid)
  const total = percentTotal(values.filter((v) => v.mode === 'percent').map((v) => v.value ?? 0))
  const fixedTotal = addMoney(...values.filter((v) => v.mode === 'amount').map((v) => v.value ?? 0))
  const over = total > MAX_PERCENT

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await onSave(
        values.map((v) => ({
          id: v.id,
          percent: v.mode === 'percent' ? v.value : null,
          amount: v.mode === 'amount' ? v.value : null,
        })),
      )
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
      {editable.map((s) => {
        const mode = modes[s.id] ?? 'percent'
        return (
          <div key={s.id} className="space-y-1">
            <label htmlFor={`split-${s.id}`} className="text-sm font-medium">
              {t(mode === 'amount' ? 'savings.splitFieldAmount' : 'savings.splitField', { name: sectorName(s) })}
            </label>
            <div className="flex gap-2">
              <Input
                id={`split-${s.id}`}
                inputMode="decimal"
                value={fields[s.id] ?? ''}
                onChange={(e) => setFields({ ...fields, [s.id]: e.target.value })}
              />
              <select
                aria-label={`${sectorName(s)}: ${t('savings.splitModePercent')} / ${t('savings.splitModeAmount')}`}
                className="min-h-11 rounded-lg border border-border bg-background px-2 text-base"
                value={mode}
                onChange={(e) => setModes({ ...modes, [s.id]: e.target.value as Mode })}
              >
                <option value="percent">{t('savings.splitModePercent')}</option>
                <option value="amount">{t('savings.splitModeAmount')}</option>
              </select>
            </div>
          </div>
        )
      })}
      <p role="status" className="text-sm font-medium">
        {t('savings.splitTotal', { percent: pct(total) })}
      </p>
      {fixedTotal > 0 && (
        <p className="text-sm text-muted-foreground">{t('savings.splitFixedTotal', { amount: formatTaka(fixedTotal, locale) })}</p>
      )}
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
