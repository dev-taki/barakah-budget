import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatTaka, parseAmount } from '@/domain/amount'
import type { Sector } from './api'
import { useSectorName } from './sectorName'

const selectClass = 'min-h-11 w-full rounded-lg border border-border bg-background px-3 text-base'

function useSubmit() {
  const { t } = useTranslation()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch {
      setError(t('savings.saveFailed'))
    } finally {
      setBusy(false)
    }
  }
  return { error, setError, busy, run }
}

/** Records money taken out of a sector, with an optional note. */
export function WithdrawForm({
  sectors,
  onSave,
}: {
  sectors: Sector[]
  onSave: (v: { sectorId: string; amount: number; note: string }) => Promise<void>
}) {
  const { t, i18n } = useTranslation()
  const sectorName = useSectorName()
  const locale = i18n.language === 'en' ? 'en' : 'bn'
  const [sectorId, setSectorId] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const { error, setError, busy, run } = useSubmit()
  const chosen = sectors.find((s) => s.id === (sectorId || sectors[0]?.id))

  function submit() {
    const a = parseAmount(amount)
    if (!a.ok) return setError(t('savings.invalidAmount'))
    if (a.value <= 0) return setError(t('savings.zeroAmount'))
    if (!chosen) return
    if (a.value > chosen.balance) return setError(t('savings.overBalance', { amount: formatTaka(chosen.balance, locale) }))
    void run(async () => {
      await onSave({ sectorId: chosen.id, amount: a.value, note: note.trim() })
      setAmount('')
      setNote('')
    })
  }

  return (
    <section aria-label={t('savings.withdrawTitle')} className="space-y-2 rounded-lg border border-border p-3">
      <h3 className="font-semibold">{t('savings.withdrawTitle')}</h3>
      <label className="block text-sm font-medium" htmlFor="w-sector">
        {t('savings.sectorField')}
      </label>
      <select id="w-sector" className={selectClass} value={chosen?.id ?? ''} onChange={(e) => setSectorId(e.target.value)}>
        {sectors.map((s) => (
          <option key={s.id} value={s.id}>
            {sectorName(s)}
          </option>
        ))}
      </select>
      <label className="block text-sm font-medium" htmlFor="w-amount">
        {t('savings.amountField')}
      </label>
      <Input id="w-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      <label className="block text-sm font-medium" htmlFor="w-note">
        {t('savings.noteField')}
      </label>
      <Input id="w-note" value={note} placeholder={t('savings.notePlaceholder')} onChange={(e) => setNote(e.target.value)} />
      {error && <p role="alert">{error}</p>}
      <Button onClick={submit} disabled={busy}>
        {t('savings.withdrawButton')}
      </Button>
    </section>
  )
}

/** Moves recorded money from one sector to another, e.g. out of Unallocated. */
export function MoveForm({
  sectors,
  onSave,
}: {
  sectors: Sector[]
  onSave: (v: { fromId: string; toId: string; amount: number; note: string }) => Promise<void>
}) {
  const { t, i18n } = useTranslation()
  const sectorName = useSectorName()
  const locale = i18n.language === 'en' ? 'en' : 'bn'
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [amount, setAmount] = useState('')
  const { error, setError, busy, run } = useSubmit()
  const from = sectors.find((s) => s.id === (fromId || sectors.find((x) => x.kind === 'unallocated')?.id || sectors[0]?.id))
  const to = sectors.find((s) => s.id === (toId || sectors.find((x) => x.id !== from?.id)?.id))

  function submit() {
    const a = parseAmount(amount)
    if (!a.ok) return setError(t('savings.invalidAmount'))
    if (a.value <= 0) return setError(t('savings.zeroAmount'))
    if (!from || !to || from.id === to.id) return setError(t('savings.sameSector'))
    if (a.value > from.balance) return setError(t('savings.overBalance', { amount: formatTaka(from.balance, locale) }))
    void run(async () => {
      await onSave({ fromId: from.id, toId: to.id, amount: a.value, note: '' })
      setAmount('')
    })
  }

  return (
    <section aria-label={t('savings.moveTitle')} className="space-y-2 rounded-lg border border-border p-3">
      <h3 className="font-semibold">{t('savings.moveTitle')}</h3>
      <label className="block text-sm font-medium" htmlFor="m-from">
        {t('savings.fromField')}
      </label>
      <select id="m-from" className={selectClass} value={from?.id ?? ''} onChange={(e) => setFromId(e.target.value)}>
        {sectors.map((s) => (
          <option key={s.id} value={s.id}>
            {sectorName(s)}
          </option>
        ))}
      </select>
      <label className="block text-sm font-medium" htmlFor="m-to">
        {t('savings.toField')}
      </label>
      <select id="m-to" className={selectClass} value={to?.id ?? ''} onChange={(e) => setToId(e.target.value)}>
        {sectors.map((s) => (
          <option key={s.id} value={s.id}>
            {sectorName(s)}
          </option>
        ))}
      </select>
      <label className="block text-sm font-medium" htmlFor="m-amount">
        {t('savings.amountField')}
      </label>
      <Input id="m-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      {error && <p role="alert">{error}</p>}
      <Button onClick={submit} disabled={busy}>
        {t('savings.moveButton')}
      </Button>
    </section>
  )
}
