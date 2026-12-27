'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { Spinner } from '@/components/admin/ui';

interface Notification { id: string; type: string; title: string; message: string; severity: string; tenantId: string | null; readAt: string | null; createdAt: string; metadata: Record<string, unknown> | null }

export default function SuperadminNotificationsPage() {
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    try { const data = await api<{ items: Notification[]; unread: number }>('/superadmin/notifications'); setItems(data.items); setUnread(data.unread); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not load notifications'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  async function markRead(id?: string) {
    setBusy(id ?? 'all'); setError(''); setNotice('');
    try { await api('/superadmin/notifications/read', { method: 'POST', body: JSON.stringify(id ? { id } : {}) }); setNotice(id ? 'Notification marked as read.' : 'All notifications marked as read.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not update notifications'); } finally { setBusy(''); }
  }
  return (
    <div>
      <PageTitle title="Notifications" subtitle="Platform events: new tenants, subscription payments, lifecycle changes, provisioning failures and domain reminders." actions={<button disabled={busy === 'all' || unread === 0} onClick={() => markRead()} className="rounded bg-emerald-500 px-4 py-2 text-sm font-bold text-[#07120c] disabled:opacity-40">Mark all as read ({unread})</button>} />
      <Notice error={error} notice={notice} />
      <Panel>
        {loading ? <Spinner label="Loading notifications..." /> : <div className="space-y-2">
          {items.map((n) => <div key={n.id} className={'rounded border p-3 ' + (n.readAt ? 'border-white/10' : 'border-emerald-400/25 bg-emerald-500/5')}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="text-sm font-bold">{n.title} <span className={'ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ' + (n.severity === 'error' ? 'bg-red-500/15 text-red-300' : n.severity === 'warning' ? 'bg-amber-500/15 text-amber-300' : n.severity === 'success' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-white/60')}>{n.severity}</span></p><p className="mt-1 text-xs text-white/55">{n.message}</p><p className="mt-1 text-[10px] text-white/30">{n.type} · {new Date(n.createdAt).toLocaleString('en-IN')}{n.tenantId ? ' · tenant ' + n.tenantId : ''}</p></div>
              {!n.readAt ? <button disabled={busy === n.id} onClick={() => markRead(n.id)} className="rounded border border-white/15 px-2.5 py-1 text-[11px] hover:bg-white/10 disabled:opacity-40">Mark read</button> : null}
            </div>
          </div>)}
          {!items.length ? <p className="py-10 text-center text-sm text-white/40">No notifications yet.</p> : null}
        </div>}
      </Panel>
    </div>
  );
}
