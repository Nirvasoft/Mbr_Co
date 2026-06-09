import React from 'react';

interface PasswordStrengthMeterProps {
  password: string;
}

function getStrength(password: string): { score: number; label: string; color: string } {
  if (!password) return { score: 0, label: '', color: '' };
  let score = 0;
  if (password.length >= 8)  score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  const levels = [
    { label: 'Very Weak', color: 'var(--clr-danger)' },
    { label: 'Weak',      color: '#f97316' },
    { label: 'Fair',      color: 'var(--clr-warning)' },
    { label: 'Strong',    color: '#84cc16' },
    { label: 'Very Strong', color: 'var(--clr-success)' },
  ];
  const idx = Math.max(0, Math.min(score - 1, 4));
  return { score, ...levels[idx] };
}

export const PasswordStrengthMeter: React.FC<PasswordStrengthMeterProps> = ({ password }) => {
  const { score, label, color } = getStrength(password);
  if (!password) return null;

  return (
    <div className="strength-meter">
      <div className="strength-bars" role="progressbar" aria-valuenow={score} aria-valuemin={0} aria-valuemax={5} aria-label={`Password strength: ${label}`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <div
            key={n}
            className={`strength-bar${score >= n ? ` active-${n}` : ''}`}
          />
        ))}
      </div>
      {label && (
        <span className="strength-label" style={{ color }}>
          {label}
        </span>
      )}
    </div>
  );
};
