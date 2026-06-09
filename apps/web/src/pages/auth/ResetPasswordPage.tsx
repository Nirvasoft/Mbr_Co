import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../api/auth.api';
import { PasswordStrengthMeter } from '../../components/auth/PasswordStrengthMeter';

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

const REQUIREMENTS = [
  { label: 'At least 12 characters',   test: (p: string) => p.length >= 12 },
  { label: 'Uppercase letter (A-Z)',    test: (p: string) => /[A-Z]/.test(p) },
  { label: 'Lowercase letter (a-z)',    test: (p: string) => /[a-z]/.test(p) },
  { label: 'Number (0-9)',              test: (p: string) => /[0-9]/.test(p) },
  { label: 'Special character',         test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

export default function ResetPasswordPage() {
  const [searchParams]            = useSearchParams();
  const navigate                  = useNavigate();
  const token                     = searchParams.get('token') || '';

  const [password, setPassword]   = useState('');
  const [confirm, setConfirm]     = useState('');
  const [showPass, setShowPass]   = useState(false);
  const [isLoading, setLoading]   = useState(false);
  const [error, setError]         = useState('');
  const [success, setSuccess]     = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Invalid or missing reset token. Please request a new link.');
    }
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    if (password.length < 12)  { setError('Password must be at least 12 characters.'); return; }

    setLoading(true);
    setError('');
    try {
      await apiClient.post('/auth/password/reset', { token, newPassword: password });
      setSuccess(true);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to reset password. The link may have expired.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-layout">
      <div className="auth-hero">
        <div className="auth-hero-content">
          <div className="auth-hero-badge">Security</div>
          <h1>Create a New Password</h1>
          <p>Choose a strong, unique password that you don't use anywhere else.</p>
          <div className="auth-hero-features">
            {REQUIREMENTS.map(({ label }) => (
              <div className="auth-hero-feature" key={label}>
                <div className="auth-hero-feature-icon">✓</div>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="auth-panel">
        <div className="auth-card">
          <div className="brand-header">
            <div className="brand-logo" style={{ background: 'linear-gradient(135deg,#22c55e,#0891b2)' }}>🔐</div>
            <div className="brand-text">
              <h2>COO System</h2>
              <span>Set new password</span>
            </div>
          </div>

          {success ? (
            <div>
              <div className="alert alert-success" role="status">
                <span>✅</span>
                <div>
                  <strong>Password reset!</strong>
                  <p style={{ marginTop: 4, fontSize: '0.85rem' }}>
                    Your password has been changed. All other sessions have been logged out for security.
                  </p>
                </div>
              </div>
              <button className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={() => navigate('/login')}>
                Sign in with new password
              </button>
            </div>
          ) : (
            <>
              <h2 style={{ fontSize: '1.375rem', fontWeight: 700, color: 'var(--clr-text)', marginBottom: '0.5rem' }}>
                Reset your password
              </h2>
              <p style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem', marginBottom: '1.75rem' }}>
                Enter a new password below. This will log out all other devices.
              </p>

              {error && (
                <div className="alert alert-error" role="alert">
                  <span>⚠️</span><span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                {/* New password */}
                <div className="form-group">
                  <label className="form-label" htmlFor="reset-password">
                    New password <span className="required">*</span>
                  </label>
                  <div className="input-wrapper">
                    <span className="input-icon input-icon-left"><IconLock /></span>
                    <input
                      id="reset-password"
                      className="form-input has-icon-left has-icon-right"
                      type={showPass ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      autoComplete="new-password"
                      autoFocus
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
                  <PasswordStrengthMeter password={password} />
                </div>

                {/* Requirements checklist */}
                {password && (
                  <div style={{ marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
                    {REQUIREMENTS.map(({ label, test }) => (
                      <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8125rem' }}>
                        <span style={{ color: test(password) ? 'var(--clr-success)' : 'var(--clr-text-3)' }}>
                          {test(password) ? '✓' : '○'}
                        </span>
                        <span style={{ color: test(password) ? 'var(--clr-text-2)' : 'var(--clr-text-3)' }}>{label}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Confirm */}
                <div className="form-group">
                  <label className="form-label" htmlFor="reset-confirm">
                    Confirm password <span className="required">*</span>
                  </label>
                  <div className="input-wrapper">
                    <span className="input-icon input-icon-left"><IconLock /></span>
                    <input
                      id="reset-confirm"
                      className={`form-input has-icon-left${confirm && confirm !== password ? ' is-error' : ''}`}
                      type="password"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      placeholder="••••••••••••"
                      autoComplete="new-password"
                    />
                  </div>
                  {confirm && confirm !== password && (
                    <div className="form-error">Passwords do not match.</div>
                  )}
                </div>

                <button
                  id="reset-submit-btn"
                  type="submit"
                  className="btn btn-primary"
                  disabled={isLoading || !token || !password || password !== confirm}
                >
                  {isLoading ? <><span className="btn-spinner" /> Resetting…</> : 'Reset password'}
                </button>
              </form>

              <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
                <Link to="/login" style={{ fontSize: '0.875rem' }}>← Back to login</Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
