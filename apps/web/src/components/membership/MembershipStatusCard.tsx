import React from 'react';
import { MemberStatus, MembershipStatus } from '../../api/membership.api';

interface Props {
  status: MembershipStatus;
  compact?: boolean;
}

const STATUS_COLORS: Record<MemberStatus, { bg: string; text: string; dot: string }> = {
  ACTIVE:     { bg: 'rgba(16,217,160,0.1)',  text: '#10d9a0', dot: '#10d9a0' },
  PENDING:    { bg: 'rgba(245,158,11,0.1)',  text: '#f59e0b', dot: '#f59e0b' },
  SUSPENDED:  { bg: 'rgba(249,115,22,0.1)',  text: '#f97316', dot: '#f97316' },
  EXPIRED:    { bg: 'rgba(100,116,139,0.1)', text: '#94a3b8', dot: '#94a3b8' },
  TERMINATED: { bg: 'rgba(239,68,68,0.1)',   text: '#ef4444', dot: '#ef4444' },
};

const TIER_COLORS: Record<number, string> = {
  1: 'linear-gradient(135deg,#64748b,#94a3b8)',
  2: 'linear-gradient(135deg,#3b82f6,#6366f1)',
  3: 'linear-gradient(135deg,#f59e0b,#f97316)',
};

/** SVG ring showing days remaining as a percentage of membership validity */
function DaysRing({ daysRemaining, totalDays, size }: { daysRemaining: number; totalDays: number; size: number }) {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, Math.max(0, daysRemaining / totalDays));
  const dash = pct * c;
  const color = pct > 0.5 ? '#10d9a0' : pct > 0.2 ? '#f59e0b' : '#ef4444';

  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={8} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={8}
        strokeDasharray={`${dash} ${c}`} strokeLinecap="round"
        style={{ transition: 'stroke-dasharray 0.8s ease' }} />
    </svg>
  );
}

export function MembershipStatusCard({ status: s, compact = false }: Props) {
  const colors = STATUS_COLORS[s.status] ?? STATUS_COLORS.PENDING;
  const tierGrad = TIER_COLORS[s.tierLevel] ?? TIER_COLORS[1];
  const totalDays = s.status === 'ACTIVE' ? (s.daysRemaining ?? 365) / Math.max(0.01, (s.daysRemaining ?? 1) / 365) : 365;

  if (compact) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
        background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 10 }}>
        <div style={{ width: 8, height: 8, borderRadius: '50%', background: colors.dot, flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{s.memberNo}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>{s.tier}</div>
        </div>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '3px 8px', borderRadius: 20,
          background: colors.bg, color: colors.text }}>{s.status}</span>
      </div>
    );
  }

  return (
    <div style={{
      background: 'var(--clr-surface)', border: '1px solid var(--clr-border)', borderRadius: 16,
      overflow: 'hidden', position: 'relative',
    }}>
      {/* Gradient header */}
      <div style={{ background: tierGrad, padding: '20px 24px 16px', position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.7)', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              {s.tier} Membership
            </div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#fff', letterSpacing: '0.02em', marginTop: 4 }}>
              {s.memberNo}
            </div>
          </div>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '4px 10px', borderRadius: 20,
            background: 'rgba(255,255,255,0.18)', color: '#fff', backdropFilter: 'blur(4px)' }}>
            {s.status}
          </span>
        </div>
      </div>

      {/* Body */}
      <div style={{ padding: '20px 24px', display: 'grid', gridTemplateColumns: '1fr auto', gap: 16, alignItems: 'center' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          {/* Dates */}
          {s.startDate && (
            <div>
              <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 2 }}>Start Date</div>
              <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>{new Date(s.startDate).toLocaleDateString()}</div>
            </div>
          )}
          {s.endDate && (
            <div>
              <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 2 }}>Expires</div>
              <div style={{ fontSize: '0.875rem', fontWeight: 600, color: s.isRenewalDue ? '#f59e0b' : 'inherit' }}>
                {new Date(s.endDate).toLocaleDateString()}
                {s.isRenewalDue && <span style={{ marginLeft: 4, fontSize: '0.7rem', color: '#f59e0b' }}>⚠ Renew soon</span>}
              </div>
            </div>
          )}

          {/* COO usage */}
          <div style={{ gridColumn: '1 / -1' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--clr-text-3)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>COO This Month</span>
              <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>
                {s.cooIssuedThisMonth} / {s.cooLimitPerMonth === null ? '∞' : s.cooLimitPerMonth}
              </span>
            </div>
            {s.cooLimitPerMonth !== null && (
              <div style={{ height: 5, background: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{
                  height: '100%', borderRadius: 3,
                  width: `${Math.min(100, (s.cooIssuedThisMonth / s.cooLimitPerMonth) * 100)}%`,
                  background: s.cooIssuedThisMonth >= s.cooLimitPerMonth ? '#ef4444' : '#3b82f6',
                  transition: 'width 0.6s ease',
                }} />
              </div>
            )}
          </div>
        </div>

        {/* Days remaining ring */}
        {s.daysRemaining !== null && s.daysRemaining !== undefined && s.status === 'ACTIVE' && (
          <div style={{ position: 'relative', width: 72, height: 72, flexShrink: 0 }}>
            <DaysRing daysRemaining={s.daysRemaining} totalDays={365} size={72} />
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ fontSize: '1rem', fontWeight: 800 }}>{s.daysRemaining}</div>
              <div style={{ fontSize: '0.58rem', color: 'var(--clr-text-3)', lineHeight: 1 }}>days</div>
            </div>
          </div>
        )}
      </div>

      {/* Certificate footer */}
      {s.certificate && (
        <div style={{ padding: '12px 24px', borderTop: '1px solid var(--clr-border)', display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(255,255,255,0.02)' }}>
          <img src={s.certificate.qrCode} alt="QR" style={{ width: 36, height: 36, borderRadius: 4 }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--clr-text-2)' }}>{s.certificate.certificateNo}</div>
            <div style={{ fontSize: '0.68rem', color: 'var(--clr-text-3)' }}>
              Valid {new Date(s.certificate.validFrom).toLocaleDateString()} – {new Date(s.certificate.validTo).toLocaleDateString()}
            </div>
          </div>
          <a href={s.certificate.downloadUrl} style={{ fontSize: '0.75rem', color: 'var(--clr-primary)', textDecoration: 'none' }}>
            ↓ Download
          </a>
        </div>
      )}
    </div>
  );
}
