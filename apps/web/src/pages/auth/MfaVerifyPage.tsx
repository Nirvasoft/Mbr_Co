import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import { OtpInput } from '../../components/auth/OtpInput';
import { apiClient } from '../../api/auth.api';

const MFA_METHODS = [
  { id: 'TOTP',  label: 'Authenticator App', icon: '🔑', desc: 'Enter the 6-digit code from your authenticator app.' },
  { id: 'EMAIL', label: 'Email',              icon: '✉️', desc: 'We\'ll send a 6-digit code to your registered email address.' },
  { id: 'SMS',   label: 'SMS',                icon: '📱', desc: 'We\'ll send a 6-digit code to your registered phone number.' },
];

const RESEND_COOL_DOWN = 60; // seconds

export default function MfaVerifyPage() {
  const navigate = useNavigate();
  const { verifyMfa, mfaPending, isLoading, error, clearError } = useAuthStore();

  const [code, setCode]                   = useState('');
  const [trustDevice, setTrustDevice]     = useState(false);
  const [countdown, setCountdown]         = useState(RESEND_COOL_DOWN);
  const [canResend, setCanResend]         = useState(false);
  const [resendStatus, setResendStatus]   = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [resendError, setResendError]     = useState('');
  const [activeMethod, setActiveMethod]   = useState<string>('');

  // Guard: redirect if no MFA pending
  useEffect(() => {
    if (!mfaPending) { navigate('/login'); return; }
    setActiveMethod(mfaPending.mfaMethod || 'TOTP');
    clearError();
  }, []);

  // Countdown timer for OTP resend
  useEffect(() => {
    if (!mfaPending || mfaPending.mfaMethod === 'TOTP') return;
    if (countdown <= 0) { setCanResend(true); return; }
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown, mfaPending]);

  const handleResend = useCallback(async () => {
    if (!canResend || !mfaPending) return;
    setCanResend(false);
    setCountdown(RESEND_COOL_DOWN);
    setCode('');
    setResendStatus('sending');
    setResendError('');

    try {
      await apiClient.post('/auth/mfa/resend', { mfaToken: mfaPending.mfaToken });
      setResendStatus('sent');
      setTimeout(() => setResendStatus('idle'), 4000);
    } catch (err: any) {
      setResendStatus('error');
      setResendError(err.response?.data?.message || 'Failed to resend. Please try again.');
    }
  }, [canResend, mfaPending]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length < 6) return;
    try {
      await verifyMfa({
        mfaToken: mfaPending!.mfaToken,
        code,
        trustDevice,
      });
      navigate('/dashboard');
    } catch {
      setCode('');
    }
  };

  if (!mfaPending) return null;

  const isTotp      = activeMethod === 'TOTP';
  const methodInfo  = MFA_METHODS.find((m) => m.id === activeMethod) || MFA_METHODS[0];

  // Determine which alternative methods to show
  const alternativeMethods = MFA_METHODS.filter(
    (m) => m.id !== activeMethod && m.id !== mfaPending.mfaMethod,
  );

  return (
    <div className="auth-layout">
      {/* Hero */}
      <div className="auth-hero">
        <div className="auth-hero-content">
          <div className="auth-hero-badge" style={{ color: 'var(--clr-accent)', borderColor: 'rgba(0,212,170,0.3)' }}>
            Two-Factor Authentication
          </div>
          <h1>One More Step to<br />Secure Access</h1>
          <p>
            Multi-factor authentication protects your account and your organization's COO
            applications from unauthorized access.
          </p>
          <div className="auth-hero-features">
            {MFA_METHODS.map(({ icon, label }) => (
              <div className="auth-hero-feature" key={label}>
                <div className="auth-hero-feature-icon">{icon}</div>
                <span>{label} verification</span>
              </div>
            ))}
            <div className="auth-hero-feature">
              <div className="auth-hero-feature-icon">🛡️</div>
              <span>Device trust management</span>
            </div>
          </div>
        </div>
      </div>

      {/* Verify panel */}
      <div className="auth-panel">
        <div className="auth-card">
          <div className="brand-header">
            <div className="brand-logo" style={{ background: 'linear-gradient(135deg,var(--clr-accent),#0891b2)' }}>
              {methodInfo.icon}
            </div>
            <div className="brand-text">
              <h2>Verify Identity</h2>
              <span>{methodInfo.label} verification</span>
            </div>
          </div>

          {/* ---- Method Switcher ---- */}
          {MFA_METHODS.length > 1 && (
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
              {MFA_METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => { setActiveMethod(m.id); setCode(''); clearError(); setResendError(''); }}
                  style={{
                    flex: 1,
                    padding: '0.5rem 0.25rem',
                    borderRadius: '8px',
                    border: `1px solid ${activeMethod === m.id ? 'var(--clr-primary)' : 'var(--clr-border)'}`,
                    background: activeMethod === m.id ? 'rgba(79,114,250,0.12)' : 'transparent',
                    color: activeMethod === m.id ? 'var(--clr-primary)' : 'var(--clr-text-3)',
                    cursor: 'pointer',
                    fontSize: '0.75rem',
                    fontWeight: activeMethod === m.id ? 600 : 400,
                    transition: 'all 0.2s',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.25rem',
                  }}
                  aria-pressed={activeMethod === m.id}
                  title={m.label}
                >
                  <span style={{ fontSize: '1.1rem' }}>{m.icon}</span>
                  <span>{m.label}</span>
                </button>
              ))}
            </div>
          )}

          <div style={{ marginBottom: '1.5rem' }}>
            <h2 style={{ fontSize: '1.375rem', fontWeight: 700, color: 'var(--clr-text)', marginBottom: '0.5rem' }}>
              Enter your code
            </h2>
            <p style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem', lineHeight: 1.6 }}>
              {isTotp
                ? 'Enter the 6-digit code from your authenticator app.'
                : mfaPending.maskedPhone && activeMethod === 'SMS'
                  ? `We sent a 6-digit code to ${mfaPending.maskedPhone}. It expires in 5 minutes.`
                  : 'We sent a 6-digit code to your registered email. It expires in 5 minutes.'
              }
            </p>
          </div>

          {/* Errors */}
          {error && (
            <div className="alert alert-error" role="alert">
              <span>⚠️</span><span>{error}</span>
            </div>
          )}
          {resendError && (
            <div className="alert alert-error" role="alert" style={{ marginBottom: '1rem' }}>
              <span>⚠️</span><span>{resendError}</span>
            </div>
          )}
          {resendStatus === 'sent' && (
            <div className="alert" style={{ background: 'rgba(0,212,170,0.08)', borderColor: 'rgba(0,212,170,0.25)', color: 'var(--clr-accent)', marginBottom: '1rem', display: 'flex', gap: '0.75rem' }}>
              <span>✅</span><span>New code sent. Check your {activeMethod === 'SMS' ? 'phone' : 'email'}.</span>
            </div>
          )}

          <form onSubmit={handleVerify} noValidate>
            <OtpInput
              value={code}
              onChange={setCode}
              disabled={isLoading}
              hasError={!!error}
              autoFocus
            />

            {/* Trust device */}
            <div style={{ marginBottom: '1.5rem' }}>
              <label className="checkbox-label" htmlFor="trust-device">
                <input
                  type="checkbox"
                  id="trust-device"
                  checked={trustDevice}
                  onChange={(e) => setTrustDevice(e.target.checked)}
                />
                <span className="checkbox-box">
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                    <path d="M1.5 5L4 7.5L8.5 2.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </span>
                Trust this device for 30 days
              </label>
            </div>

            <button
              id="mfa-verify-btn"
              type="submit"
              className="btn btn-primary"
              disabled={isLoading || code.length < 6}
            >
              {isLoading ? <><span className="btn-spinner" /> Verifying…</> : 'Verify & Continue'}
            </button>
          </form>

          {/* Resend (not for TOTP) */}
          {!isTotp && (
            <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
              {canResend ? (
                <button
                  id="mfa-resend-btn"
                  className="btn btn-ghost"
                  onClick={handleResend}
                  disabled={resendStatus === 'sending'}
                >
                  {resendStatus === 'sending' ? <><span className="btn-spinner" /> Sending…</> : 'Resend code'}
                </button>
              ) : (
                <p style={{ fontSize: '0.8125rem', color: 'var(--clr-text-3)' }}>
                  Resend code in{' '}
                  <span style={{ color: 'var(--clr-primary)', fontWeight: 600 }}>{countdown}s</span>
                </p>
              )}
            </div>
          )}

          <div style={{ textAlign: 'center', marginTop: '1rem' }}>
            <button
              className="btn btn-ghost"
              style={{ fontSize: '0.8125rem' }}
              onClick={() => navigate('/login')}
            >
              ← Back to login
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
