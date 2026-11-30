import { useTranslation } from 'react-i18next'
import { Navigate, Route, Routes } from 'react-router-dom'
import AuthGate from '@/features/auth/AuthGate'
import SignIn from '@/features/auth/SignIn'
import AcceptInvite from '@/features/household/AcceptInvite'
import HouseholdSettings from '@/features/household/HouseholdSettings'
import Onboarding from '@/features/household/Onboarding'

// Task 8 replaces this with the household ledger screen.
function LedgerPlaceholder() {
  const { t } = useTranslation()
  return <h1>{t('app.name')}</h1>
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/signin" element={<SignIn />} />
      <Route element={<AuthGate />}>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="/invite/:token" element={<AcceptInvite />} />
      </Route>
      <Route element={<AuthGate requireHousehold />}>
        <Route path="/" element={<Navigate to="/ledger/household" replace />} />
        <Route path="/ledger/household" element={<LedgerPlaceholder />} />
        <Route path="/settings/household" element={<HouseholdSettings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
