import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatTaka, parseAmount } from '@/domain/amount'
import { addMoney, suggestAllocation } from '@/domain/savings'
import type { CloseEntry, Sector } from './api'
import { useSectorName } from './sectorName'

/** Reads an allocation field: empty means 0; anything unparseable is null. */
function amountOf(text: string): number | null {
  if (text.trim() === '') return 0
  const r = parseAmount(text)
  return r.ok ? r.value : null
}

/**
 * Asks how much of a finished month's savings went to each sector, pre-filled from the split.
 * What is not allocated is added to the Unallocated sector, so nothing disappears.
 */
export default function MonthCloseDialog({
  month,
  saved,
  sectors,
  onSubmit,
  onLater,
}: {
  month: string
  saved: number
  sectors: Sector[]
  onSubmit: (entries: CloseEntry[]) => Promise<void>
  onLater: () => void
}) {
  const { t, i18n } = useTranslation()
  const sectorName = useSectorName()
  const locale = i18n.language === 'en' ? 'en' : 'bn'
  const titleId = useId()
  const [fields, setFields] = useState<Record<string, string>>(() => {
    const suggested = suggestAllocation(
      saved,
      sectors.map((s) => ({ id: s.id, kind: s.kind, splitPercent: s.splitPercent, splitAmount: s.splitAmount })),
    )
    return Object.fromEntries(sectors.map((s) => [s.id, String(suggested.find((a) => a.sectorId === s.id)?.amount ?? 0)]))
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const parsed = sectors.map((s) => ({ sector: s, amount: amountOf(fields[s.id] ?? '') }))
  const anyInvalid = parsed.some((p) => p.amount === null)
  const total = addMoney(...parsed.map((p) => p.amount ?? 0))
  const canAllocate = Math.max(saved, 0)
  const over = total > canAllocate ? addMoney(total, -canAllocate) : 0
  const rest = !anyInvalid && total < canAllocate ? addMoney(canAllocate, -total) : 0
  const monthLabel = new Intl.DateTimeFormat(locale === 'en' ? 'en-BD' : 'bn-BD', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}T00:00:00Z`))

  async function confirm() {
    const sink = sectors.find((s) => s.kind === 'unallocated') ?? sectors[0]
    const byId = new Map<string, number>()
    for (const p of parsed) if ((p.amount ?? 0) > 0) byId.set(p.sector.id, p.amount!)
    if (rest > 0 && sink) byId.set(sink.id, addMoney(byId.get(sink.id) ?? 0, rest))
    setBusy(true)
    setError(null)
    try {
      await onSubmit([...byId].map(([sectorId, amount]) => ({ sectorId, amount })))
    } catch (e) {
      // 22023: the server's clock says this month has not ended yet.
      setError(t((e as { code?: string } | null)?.code === '22023' ? 'savings.close.notEnded' : 'savings.close.failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[90dvh] w-full max-w-sm space-y-3 overflow-y-auto rounded-xl bg-background p-5"
      >
        <h2 id={titleId} className="text-lg font-semibold">
          {t('savings.close.title', { month: monthLabel })}
        </h2>
        {saved > 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('savings.close.intro', { saved: formatTaka(saved, locale), label: t('savings.suggestionLabel') })}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">{t('savings.close.nothingSaved')}</p>
        )}

        {saved > 0 && (
          <ul className="space-y-2">
            {sectors.map((s) => (
              <li key={s.id} className="space-y-1">
                <label className="text-sm font-medium" htmlFor={`close-${s.id}`}>
                  {sectorName(s)}
                </label>
                <Input
                  id={`close-${s.id}`}
                  inputMode="decimal"
                  value={fields[s.id] ?? ''}
                  onChange={(e) => setFields({ ...fields, [s.id]: e.target.value })}
                />
              </li>
            ))}
          </ul>
        )}

        {saved > 0 && (
          <div className="space-y-1 text-sm">
            <p>{t('savings.close.allocated', { amount: formatTaka(total, locale), saved: formatTaka(saved, locale) })}</p>
            {rest > 0 && <p className="text-muted-foreground">{t('savings.close.rest', { amount: formatTaka(rest, locale) })}</p>}
            {over > 0 && <p role="alert">{t('savings.close.tooMuch', { amount: formatTaka(over, locale) })}</p>}
            {anyInvalid && <p role="alert">{t('savings.invalidAmount')}</p>}
          </div>
        )}
        {error && <p role="alert">{error}</p>}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onLater} disabled={busy}>
            {t('savings.close.later')}
          </Button>
          <Button onClick={() => void confirm()} disabled={busy || anyInvalid || over > 0}>
            {t('savings.close.confirm')}
          </Button>
        </div>
      </div>
    </div>
  )
}
