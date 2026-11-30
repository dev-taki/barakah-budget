import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import AuthGate, { HomeRedirect } from '@/features/auth/AuthGate'
import SignIn from '@/features/auth/SignIn'
import AcceptInvite from '@/features/household/AcceptInvite'
import HouseholdSettings from '@/features/household/HouseholdSettings'
import Onboarding from '@/features/household/Onboarding'
import IncomeEditor from '@/features/ledger/IncomeEditor'
import LedgerLayout from '@/features/ledger/LedgerLayout'
import ExpensesPage from '@/features/expenses/ExpensesPage'
import PlanPage from '@/features/plan/PlanPage'
import SavingsPage from '@/features/savings/SavingsPage'
import ReminderSettings from '@/features/settings/ReminderSettings'
import PrivacyPage from '@/features/legal/PrivacyPage'
import SetupGuard from '@/features/setup/SetupGuard'
import SetupPage from '@/features/setup/SetupPage'

function ledgerRoute(kind: 'household' | 'personal') {
  return (
    <Route path={`/ledger/${kind}`} element={<LedgerLayout kind={kind} />}>
      <Route index element={<Navigate to="plan" replace />} />
      <Route path="plan" element={<PlanPage />} />
      <Route path="expenses" element={<ExpensesPage />} />
      <Route path="savings" element={<SavingsPage />} />
      <Route path="income" element={<IncomeEditor />} />
    </Route>
  )
}


export function AppRoutes() {
  return (
    <Routes>
      <Route path="/setup" element={<SetupPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route
        element={
          <SetupGuard>
            <Outlet />
          </SetupGuard>
        }
      >
        <Route path="/signin" element={<SignIn />} />
        {/* A personal ledger and the settings need no household: leaving one locks nobody out. */}
        <Route element={<AuthGate />}>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/invite/:token" element={<AcceptInvite />} />
          {ledgerRoute('personal')}
          <Route path="/settings/household" element={<HouseholdSettings />} />
          <Route path="/settings/reminders" element={<ReminderSettings />} />
        </Route>
        <Route element={<AuthGate requireHousehold />}>{ledgerRoute('household')}</Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
