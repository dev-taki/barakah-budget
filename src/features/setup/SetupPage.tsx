import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { isSupabaseConfigured } from '@/lib/supabaseConfig'
import { generateVapidKeys, type VapidKeys } from './vapid'

function KeyField({ id, label, value, where }: { id: string; label: string; value: string; where: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      // The field is selectable, so a manual copy still works.
    }
  }
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <Input id={id} readOnly value={value} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <Button variant="outline" onClick={copy}>
          {copied ? t('setup.copied') : t('setup.copy')}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">{where}</p>
    </div>
  )
}

export default function SetupPage() {
  const { t } = useTranslation()
  const [keys, setKeys] = useState<VapidKeys | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const configured = isSupabaseConfigured()

  async function generate() {
    setBusy(true)
    setFailed(false)
    try {
      setKeys(await generateVapidKeys())
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 py-8">
      <header className="space-y-2">
        <p className="text-sm font-medium text-muted-foreground">{t('app.name')}</p>
        <h1 className="text-2xl font-semibold">{t('setup.title')}</h1>
        <p className="text-muted-foreground">{t('setup.intro')}</p>
      </header>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t('setup.statusTitle')}</h2>
        <p role="status" className="rounded-lg bg-muted p-3 text-sm">
          {configured ? t('setup.envOk') : t('setup.envMissing')}
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">{t('setup.vapidTitle')}</h2>
        <p className="text-muted-foreground">{t('setup.vapidIntro')}</p>
        <Button onClick={generate} disabled={busy}>
          {busy ? t('setup.generating') : keys ? t('setup.regenerate') : t('setup.generate')}
        </Button>
        {failed && (
          <p role="alert" className="text-sm text-destructive">
            {t('setup.failed')}
          </p>
        )}
        {keys && (
          <div className="space-y-5">
            <KeyField id="vapid-public" label={t('setup.publicKey')} value={keys.publicKey} where={t('setup.publicWhere')} />
            <KeyField id="vapid-private" label={t('setup.privateKey')} value={keys.privateKey} where={t('setup.privateWhere')} />
            <p className="text-sm text-muted-foreground">{t('setup.subjectHint')}</p>
            <p className="text-sm text-muted-foreground">{t('setup.redeployHint')}</p>
          </div>
        )}
      </section>

      <p className="text-sm text-muted-foreground">
        {t('setup.guide')} <Link to="/privacy" className="underline">{t('privacy.title')}</Link>
      </p>
    </main>
  )
}
