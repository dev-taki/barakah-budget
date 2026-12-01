import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useMyHousehold } from '@/features/household/api'
import { markOnboarded, useOnboarded } from '@/features/household/selection'
import { pendingInvite, rememberPendingInvite } from './pendingInvite'
import { subscriptionRequired } from './subscription'
import SubscriptionPending from './SubscriptionPending'
import { useSession } from './useSession'
import { useSubscriptionStatus } from './useSubscriptionStatus'

function Loading() {
  const { t } = useTranslation()
  return (
    <p role="status" className="p-6 text-muted-foreground">
      {t('common.loading')}
    </p>
  )
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4">
      <p role="alert">{t('common.loadFailed')}</p>
      <Button onClick={onRetry}>{t('common.retry')}</Button>
    </main>
  )
}

/**
 * Signed-out visitors go to /signin (remembering where they were headed). With
 * `requireHousehold` (the household ledger), a signed-in user who belongs to no household goes
 * to `/`, which opens their personal ledger or onboarding. Everything else (the personal ledger,
 * settings) works without a household: leaving one never locks anyone out of their own ledger.
 * A failed household fetch is never read as "no household".
 */
export default function AuthGate({ requireHousehold = false }: { requireHousehold?: boolean }) {
  const location = useLocation()
  const { session, loading } = useSession()
  const { household, isLoading, isError, refetch } = useMyHousehold()
  const required = subscriptionRequired()
  const {
    subscribed,
    isLoading: subLoading,
    isError: subError,
    refetch: subRefetch,
  } = useSubscriptionStatus(required && !!session)

  if (loading || (session && requireHousehold && isLoading) || (session && required && subLoading)) return <Loading />
  if (!session) {
    const next = `${location.pathname}${location.search}`
    // Fallback if the auth redirect lands somewhere other than the invite link.
    rememberPendingInvite(location.pathname)
    return <Navigate to={`/signin?next=${encodeURIComponent(next)}`} replace />
  }
  // Only replace the screen on a failed check when there's no cached answer yet — a failed
  // *background* refetch (session already known subscribed) must not bounce an active user
  // off their current screen and lose what they were doing.
  if (required && subError && subscribed === undefined) return <LoadFailed onRetry={subRefetch} />
  if (required && subscribed === false) return <SubscriptionPending />
  const pending = pendingInvite()
  if (pending && location.pathname !== pending) return <Navigate to={pending} replace />
  if (requireHousehold && isError) return <LoadFailed onRetry={refetch} />
  if (requireHousehold && !household) return <Navigate to="/" replace />
  return <Outlet />
}

/**
 * `/`: the household ledger when the user has a household; otherwise onboarding the first time,
 * and the personal ledger once they skipped it, left a household, or were removed from one.
 */
export function HomeRedirect() {
  const { session } = useSession()
  const userId = session?.user.id
  const { household, isLoading, isError, refetch } = useMyHousehold()
  const onboarded = useOnboarded(userId)
  // Someone who has had a household is past onboarding: if they leave or are removed later,
  // `/` takes them straight to their personal ledger.
  useEffect(() => {
    if (userId && household) markOnboarded(userId)
  }, [userId, household])
  if (isLoading) return <Loading />
  if (isError) return <LoadFailed onRetry={refetch} />
  if (household) return <Navigate to="/ledger/household" replace />
  return <Navigate to={onboarded ? '/ledger/personal' : '/onboarding'} replace />
}
