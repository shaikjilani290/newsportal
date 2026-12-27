'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Metric, Notice, PageTitle, Panel } from '@/components/superadmin/superadmin-shell';
import { Spinner } from '@/components/admin/ui';

interface Health {
  database: boolean; storage: { driver: string }; queue: { waiting: number; active: number; completed: number; failed: number };
  provisioning: { mode: string; askUrl: string; failedJobs: number }; failedJobs: number; uptime: number; node: string;
  hosting: { hostname: string; platform: string; release: string; cpuCount: number; load1: number; memTotalBytes: number; memUsedBytes: number; diskTotalBytes: number; diskUsedBytes: number };
}
const bytes = (value: number) => value > 1073741824 ? (value / 1073741824).toFixed(1) + ' GB' : value > 1048576 ? (value / 1048576).toFixed(1) + ' MB' : Math.round(value / 1024) + ' KB';

export default function SuperadminSystemPage() {
  const [data, setData] = useState<Health | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<Health>('/superadmin/health').then(setData).catch((e) => setError(e instanceof Error ? e.message : 'Could not load system health')); }, []);
  if (!data) return error ? <Notice error={error} /> : <Spinner label="Checking system health..." />;
  return (
    <div>
      <PageTitle title="System health" subtitle="Database connectivity, queue state, provisioning provider and server resources." />
      <Notice error={error} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Database" value={data.database ? 'Connected' : 'Unreachable'} tone={data.database ? 'good' : 'bad'} />
        <Metric label="Failed jobs" value={data.failedJobs} tone={data.failedJobs > 0 ? 'bad' : 'good'} />
        <Metric label="Failed provisioning" value={data.provisioning.failedJobs} tone={data.provisioning.failedJobs > 0 ? 'bad' : 'good'} />
        <Metric label="API uptime" value={Math.floor(data.uptime / 3600) + ' h ' + Math.floor((data.uptime % 3600) / 60) + ' min'} tone="good" />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Queue">
          <dl className="space-y-2 text-xs">{[['Waiting', data.queue.waiting], ['Active', data.queue.active], ['Completed', data.queue.completed], ['Failed', data.queue.failed]].map(([label, value]) => <div key={String(label)} className="flex justify-between border-b border-white/5 pb-1.5"><dt className="text-white/45">{label}</dt><dd className="font-bold">{value}</dd></div>)}</dl>
        </Panel>
        <Panel title="Provisioning">
          <dl className="space-y-2 text-xs">{[['Mode', data.provisioning.mode], ['Caddy ask URL', data.provisioning.askUrl], ['Storage driver', data.storage.driver]].map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-white/5 pb-1.5"><dt className="text-white/45">{label}</dt><dd className="truncate font-mono">{value}</dd></div>)}</dl>
        </Panel>
        <Panel title="Runtime" className="lg:col-span-2">
          <dl className="grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-3">{[['Host', data.hosting.hostname], ['Platform', data.hosting.platform + ' ' + data.hosting.release], ['Node.js', data.node], ['CPUs', String(data.hosting.cpuCount)], ['Load (1m)', String(data.hosting.load1)], ['Memory', bytes(data.hosting.memUsedBytes) + ' / ' + bytes(data.hosting.memTotalBytes)], ['Disk', bytes(data.hosting.diskUsedBytes) + ' / ' + bytes(data.hosting.diskTotalBytes)], ['Storage driver', data.storage.driver]].map(([label, value]) => <div key={label} className="flex justify-between gap-3 border-b border-white/5 pb-1.5"><dt className="text-white/45">{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl>
        </Panel>
      </div>
    </div>
  );
}
