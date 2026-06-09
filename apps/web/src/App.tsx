import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from './store/auth.store';
import { AppLayout } from './components/AppLayout';

// ── Auth pages (no layout) ───────────────────────────────────
const LoginPage              = React.lazy(() => import('./pages/auth/LoginPage'));
const MfaVerifyPage          = React.lazy(() => import('./pages/auth/MfaVerifyPage'));
const ForgotPasswordPage     = React.lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage      = React.lazy(() => import('./pages/auth/ResetPasswordPage'));

// ── Public pages (no layout) ─────────────────────────────────
const PublicVerifyPage       = React.lazy(() => import('./pages/verify/PublicVerifyPage'));
const PaymentReturnPage      = React.lazy(() => import('./pages/billing/PaymentReturnPage'));

// ── Auth (settings) ──────────────────────────────────────────
const DeviceManagementPage   = React.lazy(() => import('./pages/auth/DeviceManagementPage'));

// ── Module B — Organizations ─────────────────────────────────
const OrganizationListPage    = React.lazy(() => import('./pages/organization/OrganizationListPage'));
const OrganizationProfilePage = React.lazy(() => import('./pages/organization/OrganizationProfilePage'));

// ── Module C — Membership ─────────────────────────────────────
const MembershipsListPage    = React.lazy(() => import('./pages/membership/MembershipsListPage'));
const MembershipDetailPage   = React.lazy(() => import('./pages/membership/MembershipDetailPage'));
const ApplyMembershipPage    = React.lazy(() => import('./pages/membership/ApplyMembershipPage'));
const TiersManagementPage    = React.lazy(() => import('./pages/membership/TiersManagementPage'));

// ── Module 3 — COO Form Engine ───────────────────────────────
const CooApplicationListPage   = React.lazy(() => import('./pages/applications/CooApplicationListPage'));
const CooApplicationPage       = React.lazy(() => import('./pages/applications/CooApplicationPage'));
const CooApplicationDetailPage = React.lazy(() => import('./pages/applications/CooApplicationDetailPage'));
const FormBuilderPage          = React.lazy(() => import('./pages/admin/FormBuilderPage'));
const FormTemplatesAdminPage   = React.lazy(() => import('./pages/admin/FormTemplatesAdminPage'));

// ── Module 4 — Workflow Engine ───────────────────────────────
const TaskQueuePage           = React.lazy(() => import('./pages/workflow/TaskQueuePage'));
const TaskDetailPage          = React.lazy(() => import('./pages/workflow/TaskDetailPage'));
const WorkflowDefinitionsPage = React.lazy(() => import('./pages/workflow/WorkflowDefinitionsPage'));

// ── Module 5 — Rules Engine ──────────────────────────────────
const OriginCheckPage      = React.lazy(() => import('./pages/rules/OriginCheckPage'));
const HsCodeLookupPage     = React.lazy(() => import('./pages/rules/HsCodeLookupPage'));
const HsCodeAdminPage      = React.lazy(() => import('./pages/rules/HsCodeAdminPage'));
const CountryRuleAdminPage = React.lazy(() => import('./pages/rules/CountryRuleAdminPage'));
const RuleSetAdminPage     = React.lazy(() => import('./pages/rules/RuleSetAdminPage'));

// ── Module 7 — Certificate Generation ───────────────────────
const CertificatesPage      = React.lazy(() => import('./pages/certificates/CertificatesPage'));
const CertificateDetailPage = React.lazy(() => import('./pages/certificates/CertificateDetailPage'));

// ── Module 9 — Public Verification Portal ───────────────────
const FraudAlertsPage = React.lazy(() => import('./pages/admin/FraudAlertsPage'));

// ── Module 10 — Payment & Billing ───────────────────────────
const InvoicesPage      = React.lazy(() => import('./pages/billing/InvoicesPage'));
const InvoiceDetailPage = React.lazy(() => import('./pages/billing/InvoiceDetailPage'));
const FeeSchedulePage   = React.lazy(() => import('./pages/billing/FeeSchedulePage'));

// ── Module 11 — Notifications ───────────────────────────────
const NotificationsPage         = React.lazy(() => import('./pages/notifications/NotificationsPage'));
const NotificationTemplatesPage = React.lazy(() => import('./pages/notifications/NotificationTemplatesPage'));

// ── Module 12 — Admin Portal ─────────────────────────────────
const AdminDashboardPage = React.lazy(() => import('./pages/admin/AdminDashboardPage'));
const RoleManagementPage = React.lazy(() => import('./pages/admin/RoleManagementPage'));
const AuditLogPage       = React.lazy(() => import('./pages/admin/AuditLogPage'));

// ── Module 13 — Reporting & Analytics ───────────────────────
const ReportsPage = React.lazy(() => import('./pages/reports/ReportsPage'));

// ── Module 14 — Integration Layer ────────────────────────────
const WebhooksPage          = React.lazy(() => import('./pages/integration/WebhooksPage'));
const WebhookDetailPage     = React.lazy(() => import('./pages/integration/WebhookDetailPage'));
const IntegrationConfigPage = React.lazy(() => import('./pages/integration/IntegrationConfigPage'));
const BatchJobsPage         = React.lazy(() => import('./pages/integration/BatchJobsPage'));

// ─────────────────────────────────────────────────────────────
// Page Loader (fullscreen, no layout)
// ─────────────────────────────────────────────────────────────
const PageLoader = () => (
  <div style={{
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    minHeight: '100vh', background: 'var(--clr-bg)',
  }}>
    <div style={{ textAlign: 'center' }}>
      <div style={{
        width: 40, height: 40,
        border: '3px solid rgba(79,114,250,0.2)',
        borderTopColor: 'var(--clr-primary)',
        borderRadius: '50%',
        animation: 'spin 0.8s linear infinite',
        margin: '0 auto 1rem',
      }} />
      <p style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem' }}>Loading…</p>
    </div>
  </div>
);

// ─────────────────────────────────────────────────────────────
// ProtectedRoute — redirects to /login if not authenticated
// ─────────────────────────────────────────────────────────────
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <>{children}</>;
}

// ─────────────────────────────────────────────────────────────
// AppRoute — ProtectedRoute + AppLayout in one
// ─────────────────────────────────────────────────────────────
function AppRoute({ children }: { children: React.ReactNode }) {
  return (
    <ProtectedRoute>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  );
}

// ─────────────────────────────────────────────────────────────
// AuthAwareRoot — sends authenticated users to dashboard
// ─────────────────────────────────────────────────────────────
function AuthAwareRoot() {
  const { isAuthenticated } = useAuthStore();
  return <Navigate to={isAuthenticated ? '/admin/dashboard' : '/login'} replace />;
}

// ─────────────────────────────────────────────────────────────
// App
// ─────────────────────────────────────────────────────────────
export default function App() {
  const { hydrateFromStorage } = useAuthStore();

  useEffect(() => { hydrateFromStorage(); }, []);

  return (
    <BrowserRouter>
      <React.Suspense fallback={<PageLoader />}>
        <Routes>

          {/* ── Public / Auth routes (no AppLayout) ─────────── */}
          <Route path="/login"                 element={<LoginPage />} />
          <Route path="/auth/mfa"              element={<MfaVerifyPage />} />
          <Route path="/auth/forgot-password"  element={<ForgotPasswordPage />} />
          <Route path="/auth/reset-password"   element={<ResetPasswordPage />} />

          {/* Public certificate verification (no auth) */}
          <Route path="/verify"       element={<PublicVerifyPage />} />
          <Route path="/verify/:certNo" element={<PublicVerifyPage />} />

          {/* Payment gateway return (no auth — gateway redirects here) */}
          <Route path="/payment/return" element={<PaymentReturnPage />} />
          <Route path="/payment/cancel" element={<PaymentReturnPage />} />

          {/* ── Protected routes (inside AppLayout) ─────────── */}

          {/* Dashboard — WIRE-2 fix: /dashboard → AdminDashboardPage */}
          <Route path="/dashboard"       element={<AppRoute><AdminDashboardPage /></AppRoute>} />
          <Route path="/admin/dashboard" element={<AppRoute><AdminDashboardPage /></AppRoute>} />

          {/* Settings */}
          <Route path="/settings/devices" element={<AppRoute><DeviceManagementPage /></AppRoute>} />

          {/* Module B — Organizations */}
          <Route path="/organizations"     element={<AppRoute><OrganizationListPage /></AppRoute>} />
          <Route path="/organizations/:id" element={<AppRoute><OrganizationProfilePage /></AppRoute>} />

          {/* Module C — Membership */}
          <Route path="/memberships"        element={<AppRoute><MembershipsListPage /></AppRoute>} />
          <Route path="/memberships/apply"  element={<AppRoute><ApplyMembershipPage /></AppRoute>} />
          <Route path="/memberships/:id"    element={<AppRoute><MembershipDetailPage /></AppRoute>} />
          <Route path="/admin/tiers"        element={<AppRoute><TiersManagementPage /></AppRoute>} />

          {/* Module 3 — COO Form Engine */}
          <Route path="/applications"              element={<AppRoute><CooApplicationListPage /></AppRoute>} />
          <Route path="/applications/new"          element={<AppRoute><CooApplicationPage /></AppRoute>} />
          <Route path="/applications/:id"          element={<AppRoute><CooApplicationDetailPage /></AppRoute>} />
          <Route path="/admin/form-templates"      element={<AppRoute><FormTemplatesAdminPage /></AppRoute>} />
          <Route path="/admin/form-builder/new"    element={<AppRoute><FormBuilderPage /></AppRoute>} />
          <Route path="/admin/form-builder/:id"    element={<AppRoute><FormBuilderPage /></AppRoute>} />

          {/* Module 4 — Workflow Engine */}
          <Route path="/tasks"                          element={<AppRoute><TaskQueuePage /></AppRoute>} />
          <Route path="/tasks/:id"                      element={<AppRoute><TaskDetailPage /></AppRoute>} />
          <Route path="/admin/workflow-definitions"     element={<AppRoute><WorkflowDefinitionsPage /></AppRoute>} />


          {/* Module 5 — Rules Engine */}
          <Route path="/rules/origin-check"         element={<AppRoute><OriginCheckPage /></AppRoute>} />
          <Route path="/rules/hs-lookup"            element={<AppRoute><HsCodeLookupPage /></AppRoute>} />
          <Route path="/admin/rules/hs-codes"       element={<AppRoute><HsCodeAdminPage /></AppRoute>} />
          <Route path="/admin/rules/country-rules"  element={<AppRoute><CountryRuleAdminPage /></AppRoute>} />
          <Route path="/admin/rules/rulesets"       element={<AppRoute><RuleSetAdminPage /></AppRoute>} />

          {/* Module 7 — Certificate Generation */}
          <Route path="/certificates"     element={<AppRoute><CertificatesPage /></AppRoute>} />
          <Route path="/certificates/:id" element={<AppRoute><CertificateDetailPage /></AppRoute>} />

          {/* Module 9 — Fraud Alert Admin */}
          <Route path="/admin/fraud-alerts" element={<AppRoute><FraudAlertsPage /></AppRoute>} />

          {/* Module 10 — Payment & Billing */}
          <Route path="/billing/invoices"     element={<AppRoute><InvoicesPage /></AppRoute>} />
          <Route path="/billing/invoices/:id" element={<AppRoute><InvoiceDetailPage /></AppRoute>} />
          <Route path="/admin/fee-schedules"  element={<AppRoute><FeeSchedulePage /></AppRoute>} />

          {/* Module 11 — Notifications */}
          <Route path="/notifications"                   element={<AppRoute><NotificationsPage /></AppRoute>} />
          <Route path="/admin/notification-templates"    element={<AppRoute><NotificationTemplatesPage /></AppRoute>} />

          {/* Module 12 — Admin Portal */}
          <Route path="/admin/roles"      element={<AppRoute><RoleManagementPage /></AppRoute>} />
          <Route path="/admin/audit-logs" element={<AppRoute><AuditLogPage /></AppRoute>} />

          {/* Module 13 — Reporting & Analytics */}
          <Route path="/reports" element={<AppRoute><ReportsPage /></AppRoute>} />

          {/* Module 14 — Integration Layer */}
          <Route path="/admin/integration/webhooks"       element={<AppRoute><WebhooksPage /></AppRoute>} />
          <Route path="/admin/integration/webhooks/:id"   element={<AppRoute><WebhookDetailPage /></AppRoute>} />
          <Route path="/admin/integration/configs"        element={<AppRoute><IntegrationConfigPage /></AppRoute>} />
          <Route path="/admin/integration/batch-jobs"     element={<AppRoute><BatchJobsPage /></AppRoute>} />

          {/* ── Default redirects — WIRE-3 fix ───────────────── */}
          <Route path="/" element={<AuthAwareRoot />} />
          <Route path="*" element={<AuthAwareRoot />} />

        </Routes>
      </React.Suspense>
    </BrowserRouter>
  );
}
