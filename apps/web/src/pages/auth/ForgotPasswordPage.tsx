import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../api/auth.api';

export default function ForgotPasswordPage() {
  const [email, setEmail]       = useState('');
  const [sent, setSent]         = useState(false);
  const [isLoading, setLoading] = useState(false);
  const [error, setError]       = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) { setError('Email is required.'); return; }
    setLoading(true);
    setError('');
    try {
      await apiClient.post('/auth/password/forgot', { email });
      setSent(true);
    } catch (err: any) {
      // Show generic message to prevent email enumeration
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-layout">
      <div className="auth-hero">
        <div className="auth-hero-content">
          <div className="auth-hero-badge">Account Recovery</div>
          <h1>Reset Your Password</h1>
          <p>
            Enter your email address and we'll send you a secure link to reset your password.
            Links expire after 1 hour for your security.
          </p>
          <div className="auth-hero-features">
            {[
              { icon: '📧', text: 'Secure reset link sent to your email' },
              { icon: '⏱️', text: 'Link expires in 60 minutes' },
              { icon: '🔒', text: 'Password history enforced — no reuse' },
              { icon: '🛡️', text: 'Rate-limited to prevent abuse' },
            ].map(({ icon, text }) => (
              <div className="auth-hero-feature" key={text}>
                <div className="auth-hero-feature-icon">{icon}</div>
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="auth-panel">
        <div className="auth-card">
          <div className="brand-header">
            <div className="brand-logo" style={{ background: 'linear-gradient(135deg,#f59e0b,#ef4444)' }}>🔓</div>
            <div className="brand-text">
              <h2>COO System</h2>
              <span>Password recovery</span>
            </div>
          </div>

          {sent ? (
            <div>
              <div className="alert alert-success" role="status">
                <span>✅</span>
                <div>
                  <strong>Check your inbox</strong>
                  <p style={{ marginTop: 4, fontSize: '0.85rem' }}>
                    If <strong>{email}</strong> is registered, you'll receive a reset link shortly.
                  </p>
                </div>
              </div>
              <Link to="/login">
                <button className="btn btn-secondary" style={{ marginTop: '1rem' }}>
                  ← Back to login
                </button>
              </Link>
            </div>
          ) : (
            <>
              <h2 style={{ fontSize: '1.375rem', fontWeight: 700, color: 'var(--clr-text)', marginBottom: '0.5rem' }}>
                Forgot password?
              </h2>
              <p style={{ color: 'var(--clr-text-3)', fontSize: '0.875rem', marginBottom: '1.75rem' }}>
                No worries — we'll send you reset instructions.
              </p>

              {error && (
                <div className="alert alert-error" role="alert">
                  <span>⚠️</span><span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                <div className="form-group">
                  <label className="form-label" htmlFor="forgot-email">Email address</label>
                  <input
                    id="forgot-email"
                    className="form-input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    autoComplete="email"
                    autoFocus
                  />
                </div>
                <button
                  id="forgot-submit-btn"
                  type="submit"
                  className="btn btn-primary"
                  disabled={isLoading}
                >
                  {isLoading ? <><span className="btn-spinner" /> Sending…</> : 'Send reset link'}
                </button>
              </form>

              <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
                <Link to="/login" style={{ fontSize: '0.875rem' }}>
                  ← Back to login
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
