import React from 'react';
import type { KycRecord } from '../../api/organization.api';

const STATUS_CONFIG = {
  PENDING:    { color: '#94a3b8', bg: 'rgba(148,163,184,0.1)', icon: '⏳', label: 'Pending Review' },
  IN_REVIEW:  { color: '#f59e0b', bg: 'rgba(245,158,11,0.1)',  icon: '🔍', label: 'Under Review' },
  APPROVED:   { color: '#10d9a0', bg: 'rgba(16,217,160,0.1)', icon: '✅', label: 'Approved' },
  REJECTED:   { color: '#ef4444', bg: 'rgba(239,68,68,0.1)',  icon: '❌', label: 'Rejected' },
  EXPIRED:    { color: '#f97316', bg: 'rgba(249,115,22,0.1)', icon: '⚠️', label: 'Expired' },
};

interface KycStatusTimelineProps {
  records: KycRecord[];
}

export function KycStatusTimeline({ records }: KycStatusTimelineProps) {
  if (!records.length) {
    return (
      <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--clr-text-3)' }}>
        No KYC records yet.
      </div>
    );
  }

  const sorted = [...records].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div style={{ position: 'relative', paddingLeft: '2rem' }}>
      {/* Vertical line */}
      <div style={{
        position: 'absolute', left: '0.65rem', top: 0, bottom: 0,
        width: 2, background: 'var(--clr-border)',
      }} />

      {sorted.map((record, idx) => {
        const cfg = STATUS_CONFIG[record.status] || STATUS_CONFIG.PENDING;
        const date = new Date(record.createdAt).toLocaleDateString('en-US', {
          year: 'numeric', month: 'short', day: 'numeric',
        });
        const time = new Date(record.createdAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

        return (
          <div key={record.id} style={{ position: 'relative', marginBottom: idx < sorted.length - 1 ? '1.5rem' : 0 }}>
            {/* Dot */}
            <div style={{
              position: 'absolute',
              left: -26,
              top: 4,
              width: 20,
              height: 20,
              borderRadius: '50%',
              background: cfg.bg,
              border: `2px solid ${cfg.color}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.65rem',
              zIndex: 1,
            }}>
              {cfg.icon}
            </div>

            <div style={{
              background: cfg.bg,
              border: `1px solid ${cfg.color}30`,
              borderRadius: 10,
              padding: '0.875rem 1rem',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.375rem' }}>
                <span style={{ fontWeight: 600, color: cfg.color, fontSize: '0.875rem' }}>
                  {cfg.label}
                </span>
                <span style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)' }}>
                  {date} · {time}
                </span>
              </div>
              {record.reviewedBy && (
                <p style={{ fontSize: '0.75rem', color: 'var(--clr-text-2)', margin: 0 }}>
                  Reviewed by: <strong>{record.reviewedBy}</strong>
                </p>
              )}
              {record.notes && (
                <p style={{ fontSize: '0.8125rem', color: 'var(--clr-text-2)', margin: '0.25rem 0 0', fontStyle: 'italic' }}>
                  "{record.notes}"
                </p>
              )}
              {record.nextReviewAt && (
                <p style={{ fontSize: '0.75rem', color: 'var(--clr-text-3)', margin: '0.25rem 0 0' }}>
                  Next review: {new Date(record.nextReviewAt).toLocaleDateString()}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
