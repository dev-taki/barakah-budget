import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { SAVINGS_SOURCES } from '@/domain/sources'

/**
 * The one-third model (Sahih Muslim 2984) shown as an ideal. Applying it rewrites the split, so it
 * happens only after an explicit confirmation; showing it changes nothing.
 */
export default function SunnahTemplate({ canWrite, onApply }: { canWrite: boolean; onApply: () => Promise<void> }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const source = SAVINGS_SOURCES.sunnahThird

  async function apply() {
    setBusy(true)
    setError(null)
    try {
      await onApply()
      setConfirming(false)
      setOpen(false)
    } catch {
      setConfirming(false)
      setError(t('savings.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t('savings.sunnah.button')}
      </Button>
      {open && (
        <section aria-label={t('savings.sunnah.title')} className="space-y-2 rounded-lg bg-muted p-3 text-sm">
          <h3 className="font-semibold">{t('savings.sunnah.title')}</h3>
          <p>{t('savings.sunnah.body', { label: t('savings.suggestionLabel') })}</p>
          <p>{t(source.i18nKey)}</p>
          <p className="text-muted-foreground">{source.citation}</p>
          <a href={source.url} target="_blank" rel="noreferrer" className="block break-all underline">
            {source.url}
          </a>
          <div className="flex gap-2">
            {canWrite && <Button onClick={() => setConfirming(true)}>{t('savings.sunnah.apply')}</Button>}
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('savings.sunnah.close')}
            </Button>
          </div>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {confirming && (
        <ConfirmDialog
          title={t('savings.sunnah.applyTitle')}
          body={t('savings.sunnah.applyBody')}
          confirmLabel={t('savings.sunnah.applyConfirm')}
          busy={busy}
          onConfirm={() => void apply()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  )
}
