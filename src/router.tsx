import { Navigate, Route, Routes } from 'react-router-dom'

import {
  GuestOnly,
  RedirectIfBusiness,
  RequireAuth,
  RequireBusiness,
} from './components/routing/RouteGuards'
import { AppLayout } from './layouts/AppLayout'
import { AuthLayout } from './pages/auth/AuthLayout'
import { LoginPage } from './pages/auth/LoginPage'
import { SignupPage } from './pages/auth/SignupPage'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { BusinessSetupPage } from './pages/setup/BusinessSetupPage'
import { DashboardPage } from './pages/dashboard/DashboardPage'
import { MembersPage } from './pages/members/MembersPage'
import { MemberNewPage } from './pages/members/MemberNewPage'
import { MemberProfilePage } from './pages/members/MemberProfilePage'
import { MemberEditPage } from './pages/members/MemberEditPage'
import { PlansPage } from './pages/plans/PlansPage'
import { PaymentsPage } from './pages/payments/PaymentsPage'
import { ReportsPage } from './pages/reports/ReportsPage'
import { OperationsPage } from './pages/operations/OperationsPage'
import { NotificationsPage } from './pages/notifications/NotificationsPage'
import { ArchivePage } from './pages/archive/ArchivePage'
import { SettingsPage } from './pages/settings/SettingsPage'
import { NotFoundPage } from './pages/misc/NotFoundPage'

/**
 * Central route table.
 *
 * Route laziness is deliberately deferred to the performance pass (Phase 5)
 * alongside the heavier feature pages.
 */
export function AppRoutes() {
  return (
    <Routes>
      {/* Guest-only auth routes */}
      <Route element={<GuestOnly />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>
      </Route>

      {/* Signed-in, but business may not exist yet */}
      <Route element={<RequireAuth />}>
        <Route element={<RedirectIfBusiness />}>
          <Route path="/setup" element={<BusinessSetupPage />} />
        </Route>

        {/* Signed-in + business required */}
        <Route element={<RequireBusiness />}>
          <Route element={<AppLayout />}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />

            {/* Members module (Phase 2) */}
            <Route path="/members" element={<MembersPage />} />
            <Route path="/members/new" element={<MemberNewPage />} />
            <Route path="/members/:id" element={<MemberProfilePage />} />
            <Route path="/members/:id/edit" element={<MemberEditPage />} />

            {/* Plans + Payments modules (Phase 3) */}
            <Route path="/plans" element={<PlansPage />} />
            <Route path="/payments" element={<PaymentsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/operations" element={<OperationsPage />} />

            {/* Notifications module (Phase 4) */}
            <Route path="/notifications" element={<NotificationsPage />} />

            {/* Retention & archive (Phase 5) */}
            <Route path="/archive" element={<ArchivePage />} />

            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
