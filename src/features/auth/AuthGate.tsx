import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useMyHousehold } from '@/features/household/api'
import { useSession } from './useSession'

/**
 * Signed-out visitors go to /signin (remembering where they were headed). With
 * `requireHousehold`, a signed-in user who belongs to no household goes to /onboarding.
 */
export default function AuthGate({ requireHousehold = false }: { requireHousehold?: boolean }) {
  const { t } = useTranslation()
  const location = useLocation()
  const { session, loading } = useSession()
  const { household, isLoading } = useMyHousehold()

  if (loading || (session && requireHousehold && isLoading)) {
    return (
      <p role="status" className="p-6 text-muted-foreground">
        {t('common.loading')}
      </p>
    )
  }
  if (!session) {
    const next = `${location.pathname}${location.search}`
    return <Navigate to={`/signin?next=${encodeURIComponent(next)}`} replace />
  }
  if (requireHousehold && !household) return <Navigate to="/onboarding" replace />
  return <Outlet />
}
