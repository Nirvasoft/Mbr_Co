import React from 'react';

type OrgStatus = 'PENDING_KYC' | 'ACTIVE' | 'SUSPENDED' | 'BLACKLISTED' | 'DISSOLVED';

const STATUS_CONFIG: Record<OrgStatus, { label: string; color: string; bg: string; icon: string }> = {
  PENDING_KYC: { label: 'Pending KYC', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)', icon: '⏳' },
  ACTIVE:      { label: 'Active',      color: '#10d9a0', bg: 'rgba(16,217,160,0.12)', icon: '✓' },
  SUSPENDED:   { label: 'Suspended',   color: '#f97316', bg: 'rgba(249,115,22,0.12)', icon: '⏸' },
  BLACKLISTED: { label: 'Blacklisted', color: '#ef4444', bg: 'rgba(239,68,68,0.12)',  icon: '🚫' },
  DISSOLVED:   { label: 'Dissolved',   color: '#64748b', bg: 'rgba(100,116,139,0.12)',icon: '✗' },
};

interface OrgStatusBadgeProps {
  status: OrgStatus | string;
  size?: 'sm' | 'md' | 'lg';
}

export function OrgStatusBadge({ status, size = 'md' }: OrgStatusBadgeProps) {
  const cfg = STATUS_CONFIG[status as OrgStatus] || STATUS_CONFIG.PENDING_KYC;
  const px = size === 'sm' ? '0.25rem 0.6rem' : size === 'lg' ? '0.5rem 1rem' : '0.35rem 0.75rem';
  const fs = size === 'sm' ? '0.7rem' : size === 'lg' ? '0.9rem' : '0.78rem';

  return (
    <span style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '0.35rem',
      padding: px,
      borderRadius: '20px',
      background: cfg.bg,
      border: `1px solid ${cfg.color}40`,
      color: cfg.color,
      fontSize: fs,
      fontWeight: 600,
      letterSpacing: '0.02em',
      whiteSpace: 'nowrap',
    }}>
      <span style={{ fontSize: '0.85em' }}>{cfg.icon}</span>
      {cfg.label}
    </span>
  );
}

type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

const RISK_CONFIG: Record<RiskLevel, { label: string; color: string; bg: string }> = {
  LOW:      { label: 'Low Risk',      color: '#10d9a0', bg: 'rgba(16,217,160,0.1)' },
  MEDIUM:   { label: 'Medium Risk',   color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
  HIGH:     { label: 'High Risk',     color: '#f97316', bg: 'rgba(249,115,22,0.1)' },
  CRITICAL: { label: 'Critical Risk', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' },
};

export function RiskLevelBadge({ level }: { level: RiskLevel | string }) {
  const cfg = RISK_CONFIG[level as RiskLevel] || RISK_CONFIG.LOW;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
      padding: '0.25rem 0.65rem', borderRadius: '20px',
      background: cfg.bg, border: `1px solid ${cfg.color}40`,
      color: cfg.color, fontSize: '0.75rem', fontWeight: 600,
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: cfg.color, display: 'inline-block' }} />
      {cfg.label}
    </span>
  );
}
