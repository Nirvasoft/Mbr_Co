import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import { CaptchaWidget, CaptchaWidgetRef } from '../../components/auth/CaptchaWidget';

// ---- Icon SVGs (inline) ----
const IconEmail = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
  </svg>
);
const IconLock = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
  </svg>
);
const IconEye = ({ show }: { show: boolean }) => show ? (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>
  </svg>
) : (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
  </svg>
);
const IconGoogle = () => (
  <svg width="18" height="18" viewBox="0 0 24 24">
    <path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
    <path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
    <path fill="#fbbc05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
    <path fill="#ea4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
  </svg>
);
const IconMicrosoft = () => (
  <svg width="16" height="16" viewBox="0 0 23 23">
    <rect x="1"  y="1"  width="10" height="10" fill="#f25022"/>
    <rect x="12" y="1"  width="10" height="10" fill="#7fba00"/>
    <rect x="1"  y="12" width="10" height="10" fill="#00a4ef"/>
    <rect x="12" y="12" width="10" height="10" fill="#ffb900"/>
  </svg>
);

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, isLoading, error, clearError, mfaPending } = useAuthStore();

  const captchaRef = useRef<CaptchaWidgetRef>(null);

  const [email, setEmail]             = useState('');
  const [password, setPassword]       = useState('');
  const [showPass, setShowPass]       = useState(false);
  const [remember, setRemember]       = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Redirect if MFA pending
  useEffect(() => {
    if (mfaPending) navigate('/auth/mfa');
  }, [mfaPending, navigate]);

  useEffect(() => { clearError(); }, []);

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!email.trim()) errs.email = 'Email is required.';
    else if (!/^\S+@\S+\.\S+$/.test(email)) errs.email = 'Enter a valid email address.';
    if (!password) errs.password = 'Password is required.';
    return errs;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setFieldErrors(errs); return; }
    setFieldErrors({});

    // Execute captcha (dev: instant bypass; prod: invisible hCaptcha)
    const captchaToken = await captchaRef.current?.execute() || undefined;

    try {
      const { requiresMfa } = await login({
        email: email.toLowerCase(),
        password,
        rememberDevice: remember,
        captchaToken,
      });
      if (!requiresMfa) navigate('/dashboard');
    } catch {
      captchaRef.current?.reset();
    }
  };

  return (
    <div className="auth-layout">
      {/* ---- Hero panel ---- */}
      <div className="auth-hero">
        <div className="auth-hero-content">
          <div className="auth-hero-badge">COO Issuance System</div>
          <h1>Streamline Your Certificate of Origin</h1>
          <p>
            A multi-tenant, BPMN-driven platform for exporters and chambers to issue,
            track and verify Certificates of Origin digitally — faster, smarter, compliant.
          </p>
          <div className="auth-hero-features">
            {[
              { icon: '🔐', text: 'End-to-end encrypted with PKI digital signatures' },
              { icon: '⚡', text: 'Real-time workflow tracking & instant approvals' },
              { icon: '🌏', text: 'ASEAN Form D, E, AK · RCEP · Non-preferential COO' },
              { icon: '🏢', text: 'Multi-tenant, multi-organization architecture' },
            ].map(({ icon, text }) => (
              <div className="auth-hero-feature" key={text}>
                <div className="auth-hero-feature-icon">{icon}</div>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ---- Login panel ---- */}
      <div className="auth-panel">
        <div className="auth-card">
          {/* Brand */}
          <div className="brand-header">
            <div className="brand-logo" aria-hidden="true">📜</div>
            <div className="brand-text">
              <h2>COO System</h2>
              <span>Certificate of Origin Platform</span>
            </div>
          </div>

          <h2 style={{ fontSize: '1.375rem', fontWeight: 700, marginBottom: '0.375rem', color: 'var(--clr-text)' }}>
            Welcome back
          </h2>
          <p style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem', marginBottom: '1.75rem' }}>
            Sign in to your account to continue
          </p>

          {/* Error alert */}
          {error && (
            <div className="alert alert-error" role="alert">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {/* Email */}
            <div className="form-group">
              <label className="form-label" htmlFor="login-email">
                Email address <span className="required">*</span>
              </label>
              <div className="input-wrapper">
                <span className="input-icon input-icon-left"><IconEmail /></span>
                <input
                  id="login-email"
                  className={`form-input has-icon-left${fieldErrors.email ? ' is-error' : ''}`}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  autoComplete="email"
                  autoFocus
                />
              </div>
              {fieldErrors.email && <div className="form-error">{fieldErrors.email}</div>}
            </div>

            {/* Password */}
            <div className="form-group">
              <label className="form-label" htmlFor="login-password">
                Password <span className="required">*</span>
              </label>
              <div className="input-wrapper">
                <span className="input-icon input-icon-left"><IconLock /></span>
                <input
                  id="login-password"
                  className={`form-input has-icon-left has-icon-right${fieldErrors.password ? ' is-error' : ''}`}
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="input-icon input-icon-right"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  <IconEye show={showPass} />
                </button>
              </div>
              {fieldErrors.password && <div className="form-error">{fieldErrors.password}</div>}
            </div>

            {/* Remember + Forgot */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  id="remember-device"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                <span className="checkbox-box">
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path d="M1.5 5L4 7.5L8.5 2.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </span>
                Remember this device
              </label>
              <Link
                to="/auth/forgot-password"
                style={{ fontSize: '0.8125rem', color: 'var(--clr-primary)', fontWeight: 500 }}
              >
                Forgot password?
              </Link>
            </div>

            {/* Captcha — invisible in prod, dev bypass badge shown in dev */}
            <CaptchaWidget ref={captchaRef} size="invisible" theme="dark" />

            {/* Submit */}
            <button
              id="login-submit-btn"
              type="submit"
              className="btn btn-primary"
              disabled={isLoading}
            >
              {isLoading ? <span className="btn-spinner" /> : null}
              {isLoading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          {/* SSO */}
          <div className="sso-divider">or continue with</div>
          <div className="sso-buttons">
            <button className="btn-sso" disabled title="Google SSO coming soon" aria-label="Sign in with Google">
              <IconGoogle /> Google
            </button>
            <button className="btn-sso" disabled title="Microsoft SSO coming soon" aria-label="Sign in with Microsoft">
              <IconMicrosoft /> Microsoft
            </button>
          </div>

          {/* Footer */}
          <div style={{ marginTop: '2rem', textAlign: 'center', fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>
            <Link to="/privacy" style={{ color: 'var(--clr-text-3)', marginRight: '1rem' }}>Privacy Policy</Link>
            <Link to="/support" style={{ color: 'var(--clr-text-3)' }}>Support</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
