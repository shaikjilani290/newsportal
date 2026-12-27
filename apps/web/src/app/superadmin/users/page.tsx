'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { DarkTable, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { StatusBadge } from '@/components/admin/ui';

interface UserRow {
  id: string; tenantId: string | null; tenantName: string | null; tenantSlug: string | null; name: string; email: string; role: string;
  isActive: boolean; twoFactorEnabled: boolean; lastLoginAt: string | null; createdAt: string; preferences: { dashboardLanguage?: string; readerLanguage?: string } | null;
}
interface Payload { items: UserRow[]; total: number; page: number; pageSize: number; totalPages: number }
const btn = 'rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/10 disabled:opacity-40';

export default function SuperadminUsersPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [q, setQ] = useState(''); const [role, setRole] = useState(''); const [page, setPage] = useState(1);
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    try { const query = new URLSearchParams({ page: String(page), pageSize: '25' }); if (q.trim()) query.set('q', q.trim()); if (role) query.set('role', role); setData(await api<Payload>('/superadmin/users?' + query.toString())); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load users'); }
  }, [page, q, role]);
  useEffect(() => { load(); }, [load]);
  async function toggle(user: UserRow) {
    if (!window.confirm((user.isActive ? 'Deactivate ' : 'Activate ') + user.name + ' (' + user.email + ')?' + (user.isActive ? ' All active sessions are revoked.' : ''))) return;
    setBusy(user.id); setError(''); setNotice('');
    try { await api('/superadmin/users/' + user.id, { method: 'PATCH', body: JSON.stringify({ isActive: !user.isActive }) }); setNotice('User updated.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not update the user'); } finally { setBusy(''); }
  }
  return (
    <div>
      <PageTitle title="User management" subtitle="Every platform administrator, tenant staff member and reader account. Platform administrators always see English." />
      <Notice error={error} notice={notice} />
      <Panel>
        <div className="mb-4 flex flex-wrap gap-2">
          <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Name or email" className="min-w-52 flex-1 rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm outline-none placeholder:text-white/30" />
          <select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} className="rounded border border-white/15 bg-[#0f1115] px-3 py-2 text-sm"><option value="">All roles</option><option value="super_admin">Super Admin</option><option value="tenant_admin">Tenant admin</option><option value="editor">Editor</option><option value="reporter">Reporter</option><option value="reader">Reader</option></select>
          <span className="self-center text-xs text-white/40">{data?.total ?? 0} users</span>
        </div>
        <DarkTable head={['User', 'Tenant', 'Role', 'Dashboard language', '2FA', 'Last login', 'Status', 'Actions']} empty={Boolean(data && !data.items.length)}>
          {data?.items.map((u) => <tr key={u.id} className="hover:bg-white/[0.02]">
            <td className="py-3 pr-3"><p className="font-bold">{u.name}</p><p className="text-[11px] text-white/40">{u.email}</p></td>
            <td className="px-3 py-3 text-xs">{u.tenantName ?? 'Platform'}{u.tenantSlug ? <p className="text-white/35">/{u.tenantSlug}</p> : null}</td>
            <td className="px-3 py-3 text-xs capitalize">{u.role.replaceAll('_', ' ')}</td>
            <td className="px-3 py-3 text-xs">{u.role === 'super_admin' ? 'English (fixed)' : u.role === 'reader' ? 'Reader: ' + (u.preferences?.readerLanguage ?? 'te') : 'Staff: ' + (u.preferences?.dashboardLanguage ?? 'en')}</td>
            <td className="px-3 py-3 text-xs">{u.twoFactorEnabled ? <span className="text-emerald-300">On</span> : <span className="text-white/40">Off</span>}</td>
            <td className="px-3 py-3 text-xs">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString('en-IN') : 'Never'}</td>
            <td className="px-3 py-3"><StatusBadge status={u.isActive ? 'active' : 'disabled'} /></td>
            <td className="px-3 py-3 text-right">{u.role !== 'super_admin' ? <button disabled={busy === u.id} onClick={() => toggle(u)} className={btn + (u.isActive ? ' text-amber-300' : ' text-emerald-300')}>{u.isActive ? 'Deactivate' : 'Activate'}</button> : null}</td>
          </tr>)}
        </DarkTable>
        {data && data.totalPages > 1 ? <div className="mt-4 flex items-center justify-between text-xs text-white/50"><span>Page {data.page} / {data.totalPages}</span><div className="flex gap-2"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={btn}>Previous</button><button disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)} className={btn}>Next</button></div></div> : null}
      </Panel>
    </div>
  );
}
