import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { snapReminderTime, timezoneOptions, useReminderSettings, useSaveReminderSettings, type ReminderSettings as Settings } from './api'
import { pushBlocker, subscribeToPush, unsubscribeFromPush } from './push'

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

export default function ReminderSettings() {
  const { t } = useTranslation()
  const saved = useReminderSettings()
  if (saved.isError) {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-4 py-6">
        <p role="alert">{t('ledger.loadFailed')}</p>
        <Button onClick={() => void saved.refetch()}>{t('common.retry')}</Button>
      </main>
    )
  }
  if (!saved.data) {
    return (
      <p role="status" className="p-6 text-muted-foreground">
        {t('common.loading')}
      </p>
    )
  }
  return <Form initial={saved.data} />
}

function Form({ initial }: { initial: Settings }) {
  const { t } = useTranslation()
  const save = useSaveReminderSettings()
  const [form, setForm] = useState(initial)
  const [pushError, setPushError] = useState(false)
  const [done, setDone] = useState(false)
  const blocker = pushBlocker(VAPID_PUBLIC_KEY)
  const zones = timezoneOptions(form.timezone)

  function change(patch: Partial<Settings>) {
    setDone(false)
    setForm((f) => ({ ...f, ...patch }))
  }

  async function togglePush(on: boolean) {
    setPushError(false)
    if (!on) {
      try {
        await unsubscribeFromPush()
      } catch {
        // The preference still turns off; a stale subscription is pruned when a send fails.
      }
      change({ reminderPush: false })
      return
    }
    try {
      await subscribeToPush(VAPID_PUBLIC_KEY!)
      change({ reminderPush: true })
    } catch {
      setPushError(true)
      change({ reminderPush: false })
    }
  }

  return (
    <main className="mx-auto max-w-lg space-y-6 px-4 py-6">
      <header className="space-y-1">
        <Link to="/" className="text-sm text-muted-foreground underline">
          {t('app.name')}
        </Link>
        <h1 className="text-2xl font-semibold">{t('reminders.title')}</h1>
        <p className="text-muted-foreground">{t('reminders.intro')}</p>
      </header>

      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={form.remindersEnabled}
          onChange={(e) => change({ remindersEnabled: e.target.checked })}
        />
        {t('reminders.enabled')}
      </label>

      <div className="space-y-4" aria-disabled={!form.remindersEnabled}>
        <label className="block space-y-1">
          <span className="text-sm">{t('reminders.time')}</span>
          <Input
            type="time"
            step={300}
            max="23:50"
            value={form.reminderTime}
            disabled={!form.remindersEnabled}
            onChange={(e) => e.target.value && change({ reminderTime: snapReminderTime(e.target.value) })}
          />
        </label>

        <label className="block space-y-1">
          <span className="text-sm">{t('reminders.timezone')}</span>
          <select
            className="min-h-11 w-full rounded-lg border border-border bg-background px-3 text-base"
            value={form.timezone}
            disabled={!form.remindersEnabled}
            onChange={(e) => change({ timezone: e.target.value })}
          >
            {zones.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            checked={form.reminderEmail}
            disabled={!form.remindersEnabled}
            onChange={(e) => change({ reminderEmail: e.target.checked })}
          />
          {t('reminders.email')}
        </label>

        <div className="space-y-1">
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={form.reminderPush}
              disabled={!form.remindersEnabled || blocker !== null}
              onChange={(e) => void togglePush(e.target.checked)}
            />
            {t('reminders.push')}
          </label>
          {blocker && (
            <p className="text-sm text-muted-foreground">{t(`reminders.blocker.${blocker}`)}</p>
          )}
          {pushError && (
            <p role="alert" className="text-sm">
              {t('reminders.pushFailed')}
            </p>
          )}
        </div>
        {/* Email needs the operator's Resend setup, which the app cannot see; with email as the
            only channel a reminder may never arrive, so say so and point at push. */}
        {form.remindersEnabled && form.reminderEmail && !form.reminderPush && (
          <p className="rounded-lg bg-muted p-3 text-sm">{t('reminders.emailOnlyNote')}</p>
        )}
      </div>

      {save.isError && (
        <p role="alert" className="rounded-lg bg-muted p-3 text-sm">
          {t('errors.generic')}
        </p>
      )}
      {done && (
        <p role="status" className="text-sm">
          {t('reminders.saved')}
        </p>
      )}
      <Button disabled={save.isPending} onClick={() => save.mutate(form, { onSuccess: () => setDone(true) })}>
        {t('reminders.save')}
      </Button>
    </main>
  )
}
