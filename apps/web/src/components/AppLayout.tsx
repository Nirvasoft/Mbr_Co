import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/auth.store';

// ============================================================
// Nav config — all 13 modules
// ============================================================

interface NavItem {
  path: string;
  label: string;
  icon: string;
}
interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV: NavSection[] = [
  {
    title: 'Overview',
    items: [
      { path: '/admin/dashboard', label: 'Dashboard',         icon: '⬡' },
    ],
  },
  {
    title: 'COO Operations',
    items: [
      { path: '/applications',   label: 'Applications',       icon: '📋' },
      { path: '/tasks',          label: 'Task Queue',          icon: '⚡' },
      { path: '/certificates',   label: 'Certificates',        icon: '📜' },
    ],
  },
  {
    title: 'Members',
    items: [
      { path: '/memberships',    label: 'Memberships',         icon: '🪪' },
      { path: '/organizations',  label: 'Organizations',       icon: '🏢' },
    ],
  },
  {
    title: 'Rules & Compliance',
    items: [
      { path: '/rules/origin-check', label: 'Origin Check',   icon: '🔍' },
      { path: '/rules/hs-lookup',    label: 'HS Code Lookup',  icon: '🏷️' },
    ],
  },
  {
    title: 'Finance',
    items: [
      { path: '/billing/invoices', label: 'Invoices',          icon: '💳' },
    ],
  },
  {
    title: 'Comms',
    items: [
      { path: '/notifications',  label: 'Notifications',       icon: '🔔' },
    ],
  },
  {
    title: 'Analytics',
    items: [
      { path: '/reports',        label: 'Reports',             icon: '📊' },
    ],
  },
  {
    title: 'Integration',
    items: [
      { path: '/admin/integration/webhooks',   label: 'Webhooks',      icon: '🔗' },
      { path: '/admin/integration/configs',    label: 'Integrations',  icon: '⚡' },
      { path: '/admin/integration/batch-jobs', label: 'Batch Jobs',    icon: '⚙️' },
    ],
  },
  {
    title: 'Administration',
    items: [
      { path: '/admin/roles',                    label: 'Role Management',        icon: '🛡️' },
      { path: '/admin/audit-logs',               label: 'Audit Logs',             icon: '📔' },
      { path: '/admin/form-templates',           label: 'Form Templates',         icon: '📝' },
      { path: '/admin/workflow-definitions',     label: 'Workflow Definitions',   icon: '⚙️' },
      { path: '/admin/notification-templates',   label: 'Notif Templates',        icon: '✉️' },
      { path: '/admin/fraud-alerts',             label: 'Fraud Alerts',           icon: '🚨' },
      { path: '/admin/fee-schedules',            label: 'Fee Schedules',          icon: '💰' },
      { path: '/admin/tiers',                    label: 'Membership Tiers',       icon: '🏆' },
      { path: '/admin/rules/hs-codes',           label: 'HS Code Admin',          icon: '⚙️' },
    ],
  },
];

// ============================================================
// Sidebar width constants
// ============================================================
const SIDEBAR_W   = 240;
const SIDEBAR_COL = 60;

// ============================================================
// AppLayout
// ============================================================
export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuthStore() as any;
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close mobile drawer on route change
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarW = collapsed ? SIDEBAR_COL : SIDEBAR_W;

  return (
    <>
      <style>{`
        /* ── Layout shell ── */
        .app-shell {
          display: flex;
          min-height: 100vh;
          background: var(--clr-bg);
        }

        /* ── Sidebar ── */
        .sidebar {
          width: ${SIDEBAR_W}px;
          min-width: ${SIDEBAR_W}px;
          background: linear-gradient(180deg, #0b1221 0%, #0a0f1e 100%);
          border-right: 1px solid rgba(99,120,198,0.12);
          display: flex;
          flex-direction: column;
          height: 100vh;
          position: sticky;
          top: 0;
          overflow: hidden;
          transition: width 0.25s ease, min-width 0.25s ease;
          z-index: 100;
          flex-shrink: 0;
        }
        .sidebar.collapsed {
          width: ${SIDEBAR_COL}px;
          min-width: ${SIDEBAR_COL}px;
        }

        /* ── Brand ── */
        .sb-brand {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 1.25rem 1rem;
          border-bottom: 1px solid rgba(99,120,198,0.1);
          flex-shrink: 0;
          overflow: hidden;
          white-space: nowrap;
        }
        .sb-logo {
          width: 36px; height: 36px;
          background: linear-gradient(135deg, #4f72fa, #7c3aed);
          border-radius: 10px;
          display: flex; align-items: center; justify-content: center;
          font-size: 18px;
          box-shadow: 0 0 16px rgba(79,114,250,0.35);
          flex-shrink: 0;
        }
        .sb-brand-text { overflow: hidden; }
        .sb-brand-title {
          font-size: 0.875rem; font-weight: 800;
          color: #eef0f8; line-height: 1.2; white-space: nowrap;
        }
        .sb-brand-sub {
          font-size: 0.65rem; color: rgba(160,168,200,0.5);
          text-transform: uppercase; letter-spacing: 0.08em;
          white-space: nowrap;
        }

        /* ── Nav scroll area ── */
        .sb-nav {
          flex: 1;
          overflow-y: auto;
          overflow-x: hidden;
          padding: 0.75rem 0;
          scrollbar-width: thin;
          scrollbar-color: rgba(99,120,198,0.15) transparent;
        }
        .sb-nav::-webkit-scrollbar { width: 4px; }
        .sb-nav::-webkit-scrollbar-thumb { background: rgba(99,120,198,0.15); border-radius: 9999px; }

        /* ── Section label ── */
        .sb-section-title {
          font-size: 0.625rem;
          font-weight: 700;
          color: rgba(107,116,143,0.6);
          text-transform: uppercase;
          letter-spacing: 0.1em;
          padding: 1rem 1rem 0.375rem;
          white-space: nowrap;
          overflow: hidden;
          transition: opacity 0.2s;
        }
        .collapsed .sb-section-title { opacity: 0; padding: 0.75rem 0 0.25rem; }

        /* ── Nav item ── */
        .sb-item {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 0.5rem 0.875rem;
          margin: 1px 0.5rem;
          border-radius: 8px;
          font-size: 0.8125rem;
          font-weight: 500;
          color: rgba(160,168,200,0.65);
          text-decoration: none;
          transition: all 0.15s ease;
          white-space: nowrap;
          overflow: hidden;
          position: relative;
        }
        .collapsed .sb-item {
          padding: 0.5rem 0;
          margin: 1px 0;
          border-radius: 0;
          justify-content: center;
          gap: 0;
        }
        .sb-item:hover {
          color: #eef0f8;
          background: rgba(79,114,250,0.08);
        }
        .sb-item.active {
          color: #4f72fa;
          background: rgba(79,114,250,0.12);
          font-weight: 600;
        }
        .sb-item.active::before {
          content: '';
          position: absolute;
          left: 0; top: 20%; bottom: 20%;
          width: 3px;
          background: #4f72fa;
          border-radius: 0 3px 3px 0;
        }
        .collapsed .sb-item.active::before { display: none; }
        .sb-icon {
          font-size: 1rem;
          flex-shrink: 0;
          width: 20px;
          text-align: center;
          line-height: 1;
        }
        .sb-label {
          overflow: hidden;
          text-overflow: ellipsis;
          transition: opacity 0.15s, width 0.25s;
        }
        .collapsed .sb-label {
          width: 0; opacity: 0; pointer-events: none;
        }

        /* ── Divider ── */
        .sb-divider {
          height: 1px;
          background: rgba(99,120,198,0.08);
          margin: 0.5rem 0.5rem;
        }

        /* ── Footer ── */
        .sb-footer {
          border-top: 1px solid rgba(99,120,198,0.1);
          padding: 0.875rem;
          flex-shrink: 0;
          overflow: hidden;
        }
        .sb-user {
          display: flex;
          align-items: center;
          gap: 0.625rem;
          margin-bottom: 0.625rem;
          white-space: nowrap;
          overflow: hidden;
        }
        .sb-avatar {
          width: 32px; height: 32px;
          border-radius: 50%;
          background: linear-gradient(135deg, #4f72fa, #a78bfa);
          display: flex; align-items: center; justify-content: center;
          font-size: 0.8125rem; font-weight: 700; color: #fff;
          flex-shrink: 0;
        }
        .sb-user-info { overflow: hidden; }
        .sb-user-name { font-size: 0.8rem; font-weight: 600; color: #eef0f8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .sb-user-role { font-size: 0.65rem; color: rgba(160,168,200,0.45); white-space: nowrap; }
        .sb-logout {
          display: flex; align-items: center; gap: 0.5rem;
          width: 100%; padding: 0.425rem 0.625rem;
          background: rgba(239,68,68,0.07);
          border: 1px solid rgba(239,68,68,0.12);
          border-radius: 7px;
          color: rgba(252,165,165,0.7);
          font-size: 0.75rem; font-weight: 500; cursor: pointer;
          font-family: inherit;
          transition: all 0.15s;
          white-space: nowrap; overflow: hidden;
        }
        .sb-logout:hover { background: rgba(239,68,68,0.13); color: #fca5a5; }
        .collapsed .sb-user-info, .collapsed .sb-logout span { display: none; }
        .collapsed .sb-user { justify-content: center; margin-bottom: 0; }
        .collapsed .sb-logout { justify-content: center; padding: 0.425rem; margin-top: 0.5rem; }

        /* ── Collapse toggle ── */
        .sb-toggle {
          display: flex; align-items: center; justify-content: center;
          width: 24px; height: 24px;
          background: rgba(79,114,250,0.08);
          border: 1px solid rgba(79,114,250,0.18);
          border-radius: 6px;
          color: rgba(79,114,250,0.6);
          font-size: 0.7rem; cursor: pointer;
          transition: all 0.15s;
          margin-left: auto;
          flex-shrink: 0;
        }
        .sb-toggle:hover { background: rgba(79,114,250,0.18); color: #4f72fa; }

        /* ── Main content ── */
        .app-main {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
        }

        /* ── Top bar ── */
        .app-topbar {
          height: 56px;
          background: rgba(10,15,30,0.8);
          border-bottom: 1px solid rgba(99,120,198,0.1);
          backdrop-filter: blur(12px);
          display: flex;
          align-items: center;
          padding: 0 1.5rem;
          position: sticky;
          top: 0;
          z-index: 50;
          gap: 1rem;
          flex-shrink: 0;
        }
        .topbar-breadcrumb {
          display: flex; align-items: center; gap: 0.5rem;
          font-size: 0.8125rem; color: rgba(160,168,200,0.55);
          flex: 1;
        }
        .topbar-breadcrumb .current {
          color: #eef0f8; font-weight: 600;
        }
        .topbar-actions { display: flex; align-items: center; gap: 0.75rem; }
        .topbar-notif {
          width: 34px; height: 34px;
          border-radius: 9px;
          background: rgba(255,255,255,0.04);
          border: 1px solid rgba(99,120,198,0.12);
          display: flex; align-items: center; justify-content: center;
          font-size: 0.875rem; cursor: pointer;
          transition: all 0.15s; text-decoration: none;
          color: rgba(160,168,200,0.6);
        }
        .topbar-notif:hover { background: rgba(255,255,255,0.08); color: #eef0f8; }

        /* ── Page content ── */
        .app-content {
          flex: 1;
          padding: 1.75rem 2rem;
          overflow-y: auto;
        }

        /* ── Mobile overlay ── */
        .mobile-overlay {
          display: none;
          position: fixed; inset: 0;
          background: rgba(0,0,0,0.6);
          backdrop-filter: blur(4px);
          z-index: 99;
        }
        @media (max-width: 768px) {
          .sidebar {
            position: fixed; left: 0; top: 0; bottom: 0;
            transform: translateX(-100%);
            transition: transform 0.25s ease, width 0.25s ease;
            z-index: 200;
          }
          .sidebar.mobile-open { transform: translateX(0); }
          .mobile-overlay.visible { display: block; }
          .app-topbar { position: sticky; }
          .sb-hamburger { display: flex !important; }
        }
        .sb-hamburger {
          display: none;
          align-items: center; justify-content: center;
          width: 34px; height: 34px; background: none; border: none;
          color: rgba(160,168,200,0.7); font-size: 1.25rem; cursor: pointer;
        }

        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .page-animate { animation: fadeUp 0.25s ease both; }
      `}</style>

      {/* Mobile overlay */}
      <div
        className={`mobile-overlay ${mobileOpen ? 'visible' : ''}`}
        onClick={() => setMobileOpen(false)}
      />

      <div className="app-shell">
        {/* ── Sidebar ── */}
        <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>

          {/* Brand */}
          <div className="sb-brand">
            <div className="sb-logo">📜</div>
            {!collapsed && (
              <div className="sb-brand-text">
                <div className="sb-brand-title">COO System</div>
                <div className="sb-brand-sub">Phase 5 · All Modules</div>
              </div>
            )}
            {!collapsed && (
              <button className="sb-toggle" onClick={() => setCollapsed(true)} title="Collapse sidebar">‹</button>
            )}
          </div>

          {/* Nav */}
          <nav className="sb-nav">
            {NAV.map((section, si) => (
              <div key={si}>
                {si > 0 && <div className="sb-divider" />}
                <div className="sb-section-title">{section.title}</div>
                {section.items.map(item => (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    className={({ isActive }) => `sb-item${isActive ? ' active' : ''}`}
                    title={collapsed ? item.label : undefined}
                  >
                    <span className="sb-icon">{item.icon}</span>
                    <span className="sb-label">{item.label}</span>
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>

          {/* Footer */}
          <div className="sb-footer">
            {collapsed ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                <button className="sb-toggle" onClick={() => setCollapsed(false)} title="Expand sidebar" style={{ margin: 0, marginBottom: '0.5rem' }}>›</button>
                <div className="sb-avatar">{(user?.firstName?.[0] ?? 'A').toUpperCase()}</div>
                <button className="sb-logout" onClick={handleLogout} title="Logout">⏻</button>
              </div>
            ) : (
              <>
                <div className="sb-user">
                  <div className="sb-avatar">{(user?.firstName?.[0] ?? 'A').toUpperCase()}</div>
                  <div className="sb-user-info">
                    <div className="sb-user-name">{user?.firstName} {user?.lastName}</div>
                    <div className="sb-user-role">{user?.roles?.[0] ?? 'User'}</div>
                  </div>
                </div>
                <button className="sb-logout" onClick={handleLogout}>
                  <span>⏻</span><span>Logout</span>
                </button>
              </>
            )}
          </div>
        </aside>

        {/* ── Main ── */}
        <div className="app-main">

          {/* Top bar */}
          <header className="app-topbar">
            <button className="sb-hamburger" onClick={() => setMobileOpen(true)}>☰</button>
            <div className="topbar-breadcrumb">
              <span>COO System</span>
              <span>/</span>
              <span className="current">{getCurrentLabel(location.pathname)}</span>
            </div>
            <div className="topbar-actions">
              <NavLink to="/notifications" className="topbar-notif" title="Notifications">🔔</NavLink>
              <NavLink to="/verify" className="topbar-notif" title="Verify Certificate" style={{ fontSize: '0.8rem' }}>🔍</NavLink>
            </div>
          </header>

          {/* Page content */}
          <main className="app-content">
            <div className="page-animate">
              {children}
            </div>
          </main>
        </div>
      </div>
    </>
  );
}

// ── Helper: get current page label from path ──
function getCurrentLabel(path: string): string {
  for (const section of NAV) {
    for (const item of section.items) {
      if (path === item.path || path.startsWith(item.path + '/')) return item.label;
    }
  }
  if (path.startsWith('/auth')) return 'Account Security';
  if (path.startsWith('/settings')) return 'Settings';
  if (path.startsWith('/payment')) return 'Payment';
  if (path.startsWith('/verify')) return 'Certificate Verification';
  return 'COO System';
}
