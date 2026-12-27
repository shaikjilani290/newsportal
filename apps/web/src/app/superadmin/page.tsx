'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/client-api';
import { Metric, Notice, Panel, PageTitle } from '@/components/superadmin/superadmin-shell';
import { Spinner } from '@/components/admin/ui';

interface Audit { id: string; action: string; entityType: string; createdAt: string; tenantId: string | null }
interface Payment { id: string; tenantId: string; tenantName: string; amount: number; currency: string; status: string; provider: string; createdAt: string; invoiceNumber: string | null }
interface Notification { id: string; title: string; message: string; severity: string; createdAt: string; readAt: string | null }
interface Overview {
  tenants: { total: number; active: number; trial: number; onboarding: number; pastDue: number; suspended: number };
  subscriptions: { active: number; trialing: number; pastDue: number; suspended: number; expiringSoon: number };
  mrr: number; arr: number;
  domains: { total: number; active: number; sslActive: number; pendingDns: number; provisioning: number; failed: number; suspended: number; expired: number; expiringSoon: number };
  ssl: { issued: number; pending: number; failed: number; expiringSoon: number };
  storage: { totalBytes: number; quotaBytes: number; tenants: Array<{ id: string; name: string; slug: string; planCode: string; usedBytes: number; quotaBytes: number; extraStorageGb: number }> };
  hosting: { hostname: string; cpuCount: number; load1: number; memTotalBytes: number; memUsedBytes: number; diskTotalBytes: number; diskUsedBytes: number; uptimeSeconds: number };
  failedProvisioningJobs: number; failedJobs: number;
  queue: { waiting: number; active: number; completed: number; failed: number };
  users: { total: number; readers: number; staff: number };
  articles: { total: number; published: number };
  recentPayments: Payment[]; recentAudit: Audit[];
  notifications: { unread: number; latest: Notification[] };
}
const money = (paise: number) => '₹' + Math.round(Number(paise ?? 0) / 100).toLocaleString('en-IN');
const bytes = (value: number) => value > 1073741824 ? (value / 1073741824).toFixed(1) + ' GB' : value > 1048576 ? (value / 1048576).toFixed(1) + ' MB' : Math.round(value / 1024) + ' KB';
const pct = (used: number, total: number) => total > 0 ? Math.round((used / total) * 100) : 0;

export default function SuperadminDashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<Overview>('/superadmin/overview').then(setData).catch((e) => setError(e instanceof Error ? e.message : 'Could not load the platform overview')); }, []);
  if (!data) return error ? <Notice error={error} /> : <Spinner label="Loading platform metrics..." />;
  return (
    <div>
      <PageTitle title="Platform overview" subtitle="Live tenant, subscription, domain, SSL, hosting and revenue metrics from the database." actions={<Link href="/superadmin/onboarding" className="rounded bg-emerald-500 px-4 py-2 text-sm font-bold text-[#0b1a12]">Start onboarding →</Link>} />
      {error ? <Notice error={error} /> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Total tenants" value={data.tenants.total} hint={data.tenants.active + ' active · ' + data.tenants.trial + ' trial · ' + data.tenants.onboarding + ' onboarding'} tone="good" />
        <Metric label="Active subscriptions" value={data.subscriptions.active} hint={data.subscriptions.trialing + ' trialing · ' + data.subscriptions.pastDue + ' past due'} />
        <Metric label="Monthly recurring revenue" value={money(data.mrr)} hint="Active and past-due subscriptions" tone="good" />
        <Metric label="Annual recurring revenue" value={money(data.arr)} hint="Annualised run rate" tone="good" />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Suspended tenants" value={data.tenants.suspended} hint={data.tenants.pastDue + ' past due · data never deleted automatically'} tone={data.tenants.suspended > 0 ? 'warn' : 'good'} />
        <Metric label="Expiring subscriptions (30 days)" value={data.subscriptions.expiringSoon} hint="Renew or enable auto-renew" tone={data.subscriptions.expiringSoon > 0 ? 'warn' : undefined} />
        <Metric label="Domains / SSL active" value={data.domains.total + ' / ' + data.domains.sslActive} hint={data.domains.pendingDns + ' pending DNS · ' + data.domains.failed + ' failed · ' + data.ssl.expiringSoon + ' SSL expiring'} tone={data.domains.failed > 0 || data.ssl.failed > 0 ? 'bad' : 'good'} />
        <Metric label="Failed provisioning jobs" value={data.failedProvisioningJobs} hint={data.failedJobs + ' failed queue jobs'} tone={data.failedProvisioningJobs > 0 ? 'bad' : 'good'} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Storage usage per tenant" action={<Link href="/superadmin/hosting" className="text-xs font-bold text-emerald-400">Hosting →</Link>}>
          <div className="space-y-3">
            {data.storage.tenants.map((tenant) => { const used = pct(tenant.usedBytes, tenant.quotaBytes); return (
              <div key={tenant.id}>
                <div className="flex justify-between gap-2 text-xs"><span className="truncate font-semibold">{tenant.name} <span className="text-white/35">({tenant.planCode})</span></span><span className="text-white/50">{bytes(tenant.usedBytes)} / {bytes(tenant.quotaBytes)} · {used}%</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded bg-white/10"><div className={'h-full rounded ' + (used > 90 ? 'bg-red-400' : used > 70 ? 'bg-amber-400' : 'bg-emerald-400')} style={{ width: Math.min(100, used) + '%' }} /></div>
              </div>
            ); })}
            {!data.storage.tenants.length ? <p className="text-xs text-white/40">No tenants yet.</p> : null}
          </div>
          <div className="mt-4 grid gap-2 border-t border-white/10 pt-3 text-xs text-white/60 sm:grid-cols-3">
            <p>Total used: <b className="text-white">{bytes(data.storage.totalBytes)}</b></p>
            <p>Total quota: <b className="text-white">{bytes(data.storage.quotaBytes)}</b></p>
            <p>Queue: <b className="text-white">{data.queue.waiting} waiting · {data.queue.active} active</b></p>
          </div>
        </Panel>
        <Panel title="Hosting resources">
          <dl className="space-y-2 text-xs">
            {[
              ['Host', data.hosting.hostname], ['CPUs', String(data.hosting.cpuCount)], ['Load average (1m)', String(data.hosting.load1)],
              ['Memory', bytes(data.hosting.memUsedBytes) + ' / ' + bytes(data.hosting.memTotalBytes) + ' (' + pct(data.hosting.memUsedBytes, data.hosting.memTotalBytes) + '%)'],
              ['Disk', bytes(data.hosting.diskUsedBytes) + ' / ' + bytes(data.hosting.diskTotalBytes) + ' (' + pct(data.hosting.diskUsedBytes, data.hosting.diskTotalBytes) + '%)'],
              ['Uptime', Math.floor(data.hosting.uptimeSeconds / 3600) + ' h'],
              ['Readers / staff', data.users.readers.toLocaleString('en-IN') + ' / ' + data.users.staff.toLocaleString('en-IN')],
              ['Articles', data.articles.published.toLocaleString('en-IN') + ' published / ' + data.articles.total.toLocaleString('en-IN') + ' total'],
            ].map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-white/5 pb-1.5"><dt className="text-white/45">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
          </dl>
          <Link href="/superadmin/ssl" className="mt-3 block text-xs font-bold text-emerald-400">SSL: {data.ssl.issued} issued · {data.ssl.pending} pending · {data.ssl.failed} failed →</Link>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Recent payments" action={<Link href="/superadmin/payments" className="text-xs font-bold text-emerald-400">All payments →</Link>}>
          {data.recentPayments.length ? <ul className="divide-y divide-white/10 text-sm">{data.recentPayments.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 py-2"><div className="min-w-0"><p className="truncate font-semibold">{p.tenantName}</p><p className="text-[11px] text-white/40">{p.invoiceNumber ?? 'No invoice'} · {p.provider} · {new Date(p.createdAt).toLocaleDateString('en-IN')}</p></div><div className="text-right"><p className="font-bold text-emerald-400">{money(p.amount)}</p><p className="text-[10px] uppercase text-white/40">{p.status}</p></div></li>)}</ul> : <p className="text-xs text-white/40">No payments yet.</p>}
        </Panel>
        <Panel title="Recent platform activity" action={<Link href="/superadmin/audit" className="text-xs font-bold text-emerald-400">Audit log →</Link>}>
          {data.recentAudit.length ? <ul className="space-y-2 text-sm">{data.recentAudit.map((item) => <li key={item.id} className="flex items-start gap-3"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" /><div className="min-w-0 flex-1"><p className="truncate font-medium">{item.action}</p><p className="text-[11px] text-white/40">{item.entityType} · {new Date(item.createdAt).toLocaleString('en-IN')}</p></div></li>)}</ul> : <p className="text-xs text-white/40">No activity yet.</p>}
        </Panel>
      </div>

      <Panel title="Latest notifications" className="mt-4" action={<Link href="/superadmin/notifications" className="text-xs font-bold text-emerald-400">{data.notifications.unread} unread →</Link>}>
        {data.notifications.latest.length ? <ul className="divide-y divide-white/10 text-sm">{data.notifications.latest.map((n) => <li key={n.id} className="flex items-start justify-between gap-3 py-2"><div><p className="font-semibold">{n.title}</p><p className="text-xs text-white/50">{n.message}</p></div><span className="whitespace-nowrap text-[10px] uppercase text-white/35">{n.severity} · {new Date(n.createdAt).toLocaleString('en-IN')}</span></li>)}</ul> : <p className="text-xs text-white/40">No notifications.</p>}
      </Panel>
    </div>
  );
}
