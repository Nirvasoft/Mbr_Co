import React, { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../../store/auth.store';
import { rolesApi, permissionsApi, Role, Permission } from '../../api/admin.api';

// ============================================================
// Styles
// ============================================================

const LEVEL_COLOR = (level: number) =>
  level >= 90 ? '#f87171' : level >= 60 ? '#fbbf24' : level >= 30 ? '#4f72fa' : '#64748b';

const MODULE_COLORS: Record<string, string> = {
  APPLICATIONS: '#4f72fa', CERTIFICATES: '#a78bfa', MEMBERS: '#34d399',
  BILLING: '#fbbf24', USERS: '#f87171', AUDIT: '#22d3ee',
  ADMIN: '#ec4899', KYC: '#fb923c', DOCUMENTS: '#84cc16', WORKFLOW: '#06b6d4',
};

const INPUT = {
  padding: '0.625rem 0.875rem', background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8,
  color: '#e6edf3', fontSize: '0.875rem', fontFamily: 'inherit', width: '100%', boxSizing: 'border-box' as const,
};

// ============================================================
// Create Role Modal
// ============================================================

function CreateRoleModal({ roles, onClose, onSaved }: {
  roles: Role[]; onClose: () => void; onSaved: () => void;
}) {
  const [form, setForm] = useState({ code: '', name: '', level: 0, description: '', baseRoleId: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      await rolesApi.create({
        code: form.code.toUpperCase().replace(/\s+/g, '_'),
        name: form.name, level: form.level, description: form.description,
        baseRoleId: form.baseRoleId || undefined,
      });
      onSaved();
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
      <div style={{ background: '#161b2e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 20, padding: '2rem', width: '100%', maxWidth: 480, position: 'relative' }}>
        <button onClick={onClose} style={{ position: 'absolute', top: 16, right: 16, background: 'none', border: 'none', color: 'rgba(230,237,243,0.4)', fontSize: '1.25rem', cursor: 'pointer' }}>✕</button>
        <h2 style={{ fontWeight: 800, fontSize: '1.125rem', marginBottom: '1.5rem' }}>➕ Create Custom Role</h2>
        {error && <div style={{ padding: '0.75rem', background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.25)', borderRadius: 8, color: '#f87171', fontSize: '0.8125rem', marginBottom: '1rem' }}>{error}</div>}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {[['Role Code', 'code', 'e.g. SENIOR_APPROVER'], ['Role Name', 'name', 'e.g. Senior Approver'], ['Description', 'description', 'Optional']].map(([label, field, ph]) => (
            <div key={field} style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</label>
              <input required={field !== 'description'} style={INPUT} placeholder={ph}
                value={(form as any)[field]} onChange={e => setForm(f => ({ ...f, [field]: e.target.value }))} />
            </div>
          ))}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
            <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Authority Level — {form.level}
            </label>
            <input type="range" min={0} max={89} value={form.level}
              onChange={e => setForm(f => ({ ...f, level: Number(e.target.value) }))}
              style={{ accentColor: LEVEL_COLOR(form.level), width: '100%' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'rgba(230,237,243,0.35)' }}>
              <span>0 — Viewer</span><span>89 — Near-admin</span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
            <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Clone Permissions From (optional)</label>
            <select style={INPUT} value={form.baseRoleId} onChange={e => setForm(f => ({ ...f, baseRoleId: e.target.value }))}>
              <option value="">— Start empty —</option>
              {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>

          <button type="submit" disabled={loading} id="create-role-submit"
            style={{ padding: '0.875rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 10, color: '#fff', fontWeight: 700, fontSize: '0.9375rem', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1, fontFamily: 'inherit', marginTop: '0.5rem' }}>
            {loading ? 'Creating…' : 'Create Role'}
          </button>
        </form>
      </div>
    </div>
  );
}

// ============================================================
// Main Page
// ============================================================

export default function RoleManagementPage() {
  const { accessToken: token } = useAuthStore() as any;
  const [roles, setRoles] = useState<Role[]>([]);
  const [permGrouped, setPermGrouped] = useState<Record<string, Permission[]>>({});
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);
  const [pendingPerms, setPendingPerms] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    
    setLoading(true); setError('');
    try {
      const [r, p] = await Promise.all([rolesApi.list(), permissionsApi.list()]);
      setRoles(r);
      setPermGrouped(p);
      if (!selectedRole && r.length > 0) {
        setSelectedRole(r[0]);
        setPendingPerms(new Set(r[0].permissions));
      }
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const selectRole = (role: Role) => {
    setSelectedRole(role);
    setPendingPerms(new Set(role.permissions));
    setExpandedModules(new Set());
  };

  const togglePerm = (code: string) => {
    setPendingPerms(prev => {
      const next = new Set(prev);
      next.has(code) ? next.delete(code) : next.add(code);
      return next;
    });
  };

  const toggleModule = (module: string, permCodes: string[]) => {
    const allOn = permCodes.every(c => pendingPerms.has(c));
    setPendingPerms(prev => {
      const next = new Set(prev);
      permCodes.forEach(c => allOn ? next.delete(c) : next.add(c));
      return next;
    });
  };

  const savePermissions = async () => {
    if (!selectedRole) return;
    setSaving(true);
    try {
      await rolesApi.setPermissions(selectedRole.id, Array.from(pendingPerms));
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  };

  const deleteRole = async (role: Role) => {
    if (!confirm(`Delete role "${role.name}"?`)) return;
    try {
      await rolesApi.delete(role.id);
      setSelectedRole(null);
      await load();
    } catch (e: any) { setError(e.message); }
  };

  const systemRoles = roles.filter(r => r.isSystem);
  const customRoles = roles.filter(r => !r.isSystem);
  const modules = Object.keys(permGrouped).sort();

  const isDirty = selectedRole && JSON.stringify(Array.from(pendingPerms).sort()) !== JSON.stringify([...selectedRole.permissions].sort());

  return (
    <>
      <style>{`
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to{transform:rotate(360deg)} }
        .role-item:hover { background:rgba(79,114,250,0.08) !important; }
        .perm-row:hover { background:rgba(255,255,255,0.025) !important; }
      `}</style>

      <div style={{ animation: 'fadeUp 0.3s ease', height: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem' }}>🔐 Roles & Permissions</h1>
            <p style={{ margin: 0, color: 'rgba(230,237,243,0.45)', fontSize: '0.875rem' }}>{roles.length} roles · {Object.values(permGrouped).flat().length} permissions</p>
          </div>
          <button id="create-role" onClick={() => setCreateOpen(true)}
            style={{ padding: '0.75rem 1.5rem', background: 'linear-gradient(135deg,#4f72fa,#7c5cfc)', border: 'none', borderRadius: 10, color: '#fff', fontWeight: 700, fontSize: '0.875rem', cursor: 'pointer', fontFamily: 'inherit' }}>
            + New Role
          </button>
        </div>

        {error && <div style={{ padding: '0.75rem 1rem', background: 'rgba(220,53,69,0.1)', border: '1px solid rgba(220,53,69,0.25)', borderRadius: 10, color: '#f87171', fontSize: '0.875rem', marginBottom: '1rem' }}>{error}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: '1.25rem', height: 'calc(100vh - 200px)', minHeight: 500 }}>
          {/* Left: Role list */}
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '0.875rem 1rem', borderBottom: '1px solid rgba(255,255,255,0.07)', fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              SYSTEM ROLES ({systemRoles.length})
            </div>
            {loading ? (
              <div style={{ padding: '2rem', textAlign: 'center' }}><div style={{ width: 28, height: 28, border: '3px solid rgba(79,114,250,0.2)', borderTopColor: '#4f72fa', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto' }} /></div>
            ) : systemRoles.map(role => (
              <div key={role.id} className="role-item"
                onClick={() => selectRole(role)}
                style={{ padding: '0.75rem 1rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.625rem', background: selectedRole?.id === role.id ? 'rgba(79,114,250,0.12)' : 'transparent', borderLeft: selectedRole?.id === role.id ? '3px solid #4f72fa' : '3px solid transparent', transition: 'all 0.15s' }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: LEVEL_COLOR(role.level), flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.8125rem', color: '#e6edf3', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{role.name}</div>
                  <div style={{ fontSize: '0.7rem', color: 'rgba(230,237,243,0.35)' }}>L{role.level} · {role._count?.userRoles ?? 0} users</div>
                </div>
                <span style={{ fontSize: '0.65rem', fontWeight: 700, padding: '0.15rem 0.4rem', borderRadius: 100, background: 'rgba(79,114,250,0.15)', color: '#4f72fa' }}>SYS</span>
              </div>
            ))}

            {customRoles.length > 0 && (
              <>
                <div style={{ padding: '0.875rem 1rem', borderTop: '1px solid rgba(255,255,255,0.07)', borderBottom: '1px solid rgba(255,255,255,0.07)', fontSize: '0.7rem', fontWeight: 700, color: 'rgba(230,237,243,0.4)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  CUSTOM ROLES ({customRoles.length})
                </div>
                {customRoles.map(role => (
                  <div key={role.id} className="role-item"
                    onClick={() => selectRole(role)}
                    style={{ padding: '0.75rem 1rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.625rem', background: selectedRole?.id === role.id ? 'rgba(79,114,250,0.12)' : 'transparent', borderLeft: selectedRole?.id === role.id ? '3px solid #4f72fa' : '3px solid transparent', transition: 'all 0.15s' }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: LEVEL_COLOR(role.level), flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.8125rem', color: '#e6edf3', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{role.name}</div>
                      <div style={{ fontSize: '0.7rem', color: 'rgba(230,237,243,0.35)' }}>L{role.level}</div>
                    </div>
                    <button onClick={e => { e.stopPropagation(); deleteRole(role); }}
                      style={{ background: 'none', border: 'none', color: 'rgba(248,113,113,0.6)', cursor: 'pointer', fontSize: '0.8rem', padding: '0.25rem' }}>🗑</button>
                  </div>
                ))}
              </>
            )}
          </div>

          {/* Right: Permission matrix */}
          <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 16, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            {selectedRole ? (
              <>
                <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.07)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: LEVEL_COLOR(selectedRole.level), display: 'inline-block' }} />
                      {selectedRole.name}
                      {selectedRole.isSystem && <span style={{ fontSize: '0.65rem', fontWeight: 700, padding: '0.15rem 0.45rem', borderRadius: 100, background: 'rgba(79,114,250,0.15)', color: '#4f72fa' }}>SYSTEM</span>}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)', marginTop: '0.25rem' }}>{pendingPerms.size} permissions selected</div>
                  </div>
                  {isDirty && (
                    <button id="save-permissions" onClick={savePermissions} disabled={saving}
                      style={{ padding: '0.625rem 1.5rem', background: 'linear-gradient(135deg,#4ade80,#22d3ee)', border: 'none', borderRadius: 9, color: '#0d1117', fontWeight: 800, fontSize: '0.875rem', cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1, fontFamily: 'inherit' }}>
                      {saving ? 'Saving…' : '✓ Save Changes'}
                    </button>
                  )}
                </div>

                <div style={{ overflow: 'auto', flex: 1 }}>
                  {modules.map(mod => {
                    const perms = permGrouped[mod] ?? [];
                    const codes = perms.map(p => p.code);
                    const allOn = codes.every(c => pendingPerms.has(c));
                    const someOn = codes.some(c => pendingPerms.has(c));
                    const isExpanded = expandedModules.has(mod);

                    return (
                      <div key={mod} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                        {/* Module header */}
                        <div onClick={() => setExpandedModules(prev => { const n = new Set(prev); n.has(mod) ? n.delete(mod) : n.add(mod); return n; })}
                          style={{ padding: '0.875rem 1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', userSelect: 'none' }}>
                          <div style={{ width: 12, height: 12, borderRadius: 3, border: `2px solid ${MODULE_COLORS[mod] ?? '#4f72fa'}`, background: allOn ? (MODULE_COLORS[mod] ?? '#4f72fa') : someOn ? 'rgba(79,114,250,0.3)' : 'transparent', flexShrink: 0, cursor: 'pointer' }}
                            onClick={e => { e.stopPropagation(); toggleModule(mod, codes); }} />
                          <span style={{ fontWeight: 700, fontSize: '0.8125rem', color: MODULE_COLORS[mod] ?? '#e6edf3', flex: 1 }}>{mod}</span>
                          <span style={{ fontSize: '0.7rem', color: 'rgba(230,237,243,0.35)' }}>{codes.filter(c => pendingPerms.has(c)).length}/{codes.length}</span>
                          <span style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.3)', transition: 'transform 0.15s', transform: isExpanded ? 'rotate(180deg)' : 'none' }}>▾</span>
                        </div>

                        {/* Permission rows */}
                        {isExpanded && perms.map(perm => (
                          <div key={perm.id} className="perm-row"
                            onClick={() => togglePerm(perm.code)}
                            style={{ padding: '0.625rem 1.25rem 0.625rem 3.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', transition: 'background 0.1s' }}>
                            <input type="checkbox" id={`perm-${perm.id}`} checked={pendingPerms.has(perm.code)} onChange={() => togglePerm(perm.code)}
                              onClick={e => e.stopPropagation()} style={{ accentColor: '#4f72fa', width: 15, height: 15, cursor: 'pointer', flexShrink: 0 }} />
                            <div style={{ flex: 1 }}>
                              <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#e6edf3', fontFamily: 'monospace' }}>{perm.code}</div>
                              <div style={{ fontSize: '0.75rem', color: 'rgba(230,237,243,0.4)' }}>{perm.description}</div>
                            </div>
                            <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.15rem 0.45rem', borderRadius: 100, background: 'rgba(255,255,255,0.06)', color: 'rgba(230,237,243,0.5)', textTransform: 'uppercase' }}>
                              {perm.action}
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '0.75rem', color: 'rgba(230,237,243,0.3)' }}>
                <div style={{ fontSize: '2.5rem' }}>🔐</div>
                <p style={{ margin: 0, fontSize: '0.875rem' }}>Select a role to edit its permissions</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {createOpen && (
        <CreateRoleModal roles={roles} onClose={() => setCreateOpen(false)} onSaved={() => { setCreateOpen(false); load(); }} />
      )}
    </>
  );
}
