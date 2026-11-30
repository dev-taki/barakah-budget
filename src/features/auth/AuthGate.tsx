import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useMyHousehold } from '@/features/household/api'
import { pendingInvite, rememberPendingInvite } from './pendingInvite'
import { useSession } from './useSession'

/**
 * Signed-out visitors go to /signin (remembering where they were headed). With
 * `requireHousehold`, a signed-in user who belongs to no household goes to /onboarding.
 * A failed household fetch is never read as "no household".
 */
export default function AuthGate({ requireHousehold = false }: { requireHousehold?: boolean }) {
  const { t } = useTranslation()
  const location = useLocation()
  const { session, loading } = useSession()
  const { household, isLoading, isError, refetch } = useMyHousehold()

  if (loading || (session && requireHousehold && isLoading)) {
    return (
      <p role="status" className="p-6 text-muted-foreground">
        {t('common.loading')}
      </p>
    )
  }
  if (!session) {
    const next = `${location.pathname}${location.search}`
    // Fallback if the auth redirect lands somewhere other than the invite link.
    rememberPendingInvite(location.pathname)
    return <Navigate to={`/signin?next=${encodeURIComponent(next)}`} replace />
  }
  const pending = pendingInvite()
  if (pending && location.pathname !== pending) return <Navigate to={pending} replace />
  if (requireHousehold && isError) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4">
        <p role="alert">{t('common.loadFailed')}</p>
        <Button onClick={refetch}>{t('common.retry')}</Button>
      </main>
    )
  }
  if (requireHousehold && !household) return <Navigate to="/onboarding" replace />
  return <Outlet />
}
