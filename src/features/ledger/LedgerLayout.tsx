import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useSearchParams } from 'react-router-dom'
import { AppLogo } from '@/components/AppLogo'
import { Button } from '@/components/ui/button'
import { useSignOut } from '@/features/auth/useSignOut'
import { useMyHousehold } from '@/features/household/api'
import { monthKey } from '@/domain/month'
import { cn } from '@/lib/utils'
import { useEarliestMonth, useLedgerStatus, usePersonalLedgerId, useProfile, useSetLocale } from './api'
import type { LedgerContext } from './context'
import { resolveMonth, shiftMonth } from './month'
import MonthCloseGate from '@/features/savings/MonthCloseGate'
import StatusHeader from './StatusHeader'

const SUBTABS = ['plan', 'expenses', 'savings', 'income'] as const

const tabClass = ({ isActive }: { isActive: boolean }) =>
  cn('min-h-11 flex-1 rounded-lg px-3 py-2 text-center text-sm font-medium', isActive ? 'bg-primary text-primary-foreground' : 'bg-muted')

export default function LedgerLayout({ kind }: { kind: 'household' | 'personal' }) {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const { household, role, memberships, select, isLoading: householdsLoading } = useMyHousehold()
  const signOut = useSignOut()
  const personal = usePersonalLedgerId()
  const profile = useProfile()
  const setLocale = useSetLocale()

  // The saved language wins over the default once the profile arrives.
  const savedLocale = profile.data?.locale
  useEffect(() => {
    if (savedLocale && i18n.language !== savedLocale) void i18n.changeLanguage(savedLocale)
  }, [savedLocale, i18n])

  const ledgerId = (kind === 'household' ? household?.ledgerId : personal.data) ?? ''
  const timezone = profile.data?.timezone
  const earliest = useEarliestMonth(ledgerId)
  const current = timezone ? monthKey(new Date(), timezone) : ''
  const bounds = current
    ? {
        min: earliest.data && earliest.data < current ? earliest.data : current,
        max: shiftMonth(current, 1),
      }
    : { min: '', max: '' }
  const month = current ? resolveMonth(params.get('m'), bounds, current) : ''
  const ready = !!ledgerId && !!month && !earliest.isPending
  const data = useLedgerStatus(ready ? ledgerId : '', month)

  if (profile.isError || personal.isError || data.isError) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4">
        <p role="alert">{t('ledger.loadFailed')}</p>
        <Button
          onClick={() => {
            void profile.refetch()
            void personal.refetch()
            data.refetch()
          }}
        >
          {t('common.retry')}
        </Button>
      </main>
    )
  }
  if (!ready) {
    return (
      <p role="status" className="p-6 text-muted-foreground">
        {t('common.loading')}
      </p>
    )
  }

  const canWrite = kind === 'personal' || role === 'partner'
  const context: LedgerContext = { kind, ledgerId, month, canWrite }
  const go = (delta: number) => setParams({ m: shiftMonth(month, delta) }, { replace: true })
  const lang = i18n.language === 'en' ? 'en' : 'bn'
  const monthLabel = new Intl.DateTimeFormat(lang === 'en' ? 'en-BD' : 'bn-BD', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}T00:00:00Z`))
  const search = params.get('m') ? `?m=${month}` : ''

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-3 px-4 pb-8 pt-3">
      <header className="flex items-center justify-between gap-2">
        <h1 className="flex items-center gap-2 text-lg font-semibold">
          <AppLogo className="h-7 w-7 rounded-md" alt="" />
          {t('app.name')}
        </h1>
        <details className="relative">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm">{t('ledger.menu')}</summary>
          <div className="absolute end-0 z-10 flex w-48 flex-col gap-1 rounded-lg border border-border bg-background p-2 shadow">
            <p className="px-2 text-xs text-muted-foreground">{t('ledger.language')}</p>
            {(['bn', 'en'] as const).map((l) => (
              <Button
                key={l}
                variant={lang === l ? 'default' : 'ghost'}
                aria-pressed={lang === l}
                onClick={() => {
                  void i18n.changeLanguage(l)
                  setLocale.mutate(l)
                }}
              >
                {l === 'bn' ? 'বাংলা' : 'English'}
              </Button>
            ))}
            <Link to="/settings/household" className="flex min-h-11 items-center px-2 text-sm">
              {household ? t('ledger.settings') : t('household.noneTitle')}
            </Link>
            <Link to="/settings/reminders" className="flex min-h-11 items-center px-2 text-sm">
              {t('ledger.reminders')}
            </Link>
            <Button variant="ghost" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
              {t('auth.signOut')}
            </Button>
          </div>
        </details>
      </header>
      {signOut.isError && (
        <p role="alert" className="rounded-lg bg-muted p-3 text-sm">
          {t('auth.signOutFailed')}
        </p>
      )}

      {/* Without a household there is only the personal ledger: no household tab. */}
      {household || householdsLoading ? (
        <nav aria-label="ledger" className="flex gap-2">
          <NavLink to={`/ledger/household${search}`} className={() => tabClass({ isActive: kind === 'household' })}>
            {t('ledger.household')}
          </NavLink>
          <NavLink to={`/ledger/personal${search}`} className={() => tabClass({ isActive: kind === 'personal' })}>
            {t('ledger.personal')}
          </NavLink>
        </nav>
      ) : (
        <p className="text-sm text-muted-foreground">{t('ledger.noHouseholdNote')}</p>
      )}

      {kind === 'household' && memberships.length > 1 && household && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">{t('ledger.householdPicker')}</span>
          <select
            aria-label={t('ledger.householdPicker')}
            className="min-h-11 w-full rounded-lg border border-border bg-background px-3 text-base"
            value={household.id}
            onChange={(e) => select(e.target.value)}
          >
            {memberships.map((m) => (
              <option key={m.household.id} value={m.household.id}>
                {m.role === 'viewer' ? t('ledger.viewOnly', { name: m.household.name }) : m.household.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          aria-label={t('ledger.monthPrev')}
          disabled={month <= bounds.min}
          onClick={() => go(-1)}
        >
          ‹
        </Button>
        <p className="font-medium">{monthLabel}</p>
        <Button
          variant="ghost"
          aria-label={t('ledger.monthNext')}
          disabled={month >= bounds.max}
          onClick={() => go(1)}
        >
          ›
        </Button>
      </div>

      <StatusHeader status={data.status} />
      {!canWrite && <p className="text-sm text-muted-foreground">{t('ledger.viewerNote')}</p>}

      <nav aria-label="sections" className="flex gap-2">
        {SUBTABS.map((s) => (
          <NavLink key={s} to={`${s}${search}`} className={tabClass}>
            {t(`ledger.tabs.${s}`)}
          </NavLink>
        ))}
      </nav>

      <Outlet context={context} />
      <MonthCloseGate ledgerId={ledgerId} currentMonth={current} canWrite={canWrite} />
    </div>
  )
}
