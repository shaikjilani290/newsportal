'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/client-api';
import { Metric, Panel } from '@/components/superadmin/superadmin-shell';
import { Spinner, ErrorBox } from '@/components/admin/ui';

interface Audit { id: string; action: string; entityType: string; createdAt: string; tenantId: string | null }
interface Overview {
  tenants: { total: number; active: number; trial: number; pastDue: number; suspended: number };
  users: { total: number; readers: number };
  articles: { total: number; published: number };
  mrr: number; queue: { active: number; waiting: number; failed: number; completed?: number }; failedJobs: number;
  storageBytes: number; recentAudit: Audit[];
}
const money = (paise: number) => '₹' + Math.round(paise / 100).toLocaleString('te-IN');
const bytes = (value: number) => value > 1073741824 ? (value / 1073741824).toFixed(1) + ' GB' : value > 1048576 ? (value / 1048576).toFixed(1) + ' MB' : Math.round(value / 1024) + ' KB';

export default function SuperadminDashboard() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<Overview>('/superadmin/overview').then(setData).catch((e) => setError(e instanceof Error ? e.message : 'లోడ్ విఫలమైంది')); }, []);
  if (!data) return error ? <ErrorBox message={error} /> : <Spinner label="ప్లాట్‌ఫారమ్ డేటా లోడ్ అవుతోంది..." />;
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[11px] uppercase tracking-[0.18em] text-emerald-400">ప్లాట్‌ఫారమ్ నియంత్రణ</p><h1 className="mt-1 text-2xl font-black md:text-3xl">అవలోకనం</h1><p className="mt-1 text-sm text-white/50">అన్ని ప్రచురణలు, ఆదాయం, క్యూ మరియు వ్యవస్థ ఆరోగ్యం ఒకే చోట.</p></div><Link href="/superadmin/tenants" className="rounded bg-emerald-500 px-4 py-2 text-sm font-bold text-[#0b1a12]">కొత్త ప్రచురణ →</Link></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="ప్రచురణలు" value={data.tenants.total} hint={data.tenants.active + ' యాక్టివ్ · ' + data.tenants.trial + ' ట్రయల్'} tone="good" />
        <Metric label="నెలవారీ ఆదాయం (MRR)" value={money(data.mrr)} hint="యాక్టివ్ సబ్‌స్క్రిప్షన్ల ఆధారంగా" tone="good" />
        <Metric label="పాఠకులు" value={data.users.readers.toLocaleString('te-IN')} hint={data.users.total + ' మొత్తం ఖాతాలు'} />
        <Metric label="ప్రచురిత వార్తలు" value={data.articles.published.toLocaleString('te-IN')} hint={data.articles.total + ' మొత్తం వార్తలు'} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="క్యూ పెండింగ్" value={data.queue.waiting} hint={data.queue.active + ' ప్రాసెసింగ్'} tone={data.queue.waiting > 50 ? 'warn' : undefined} />
        <Metric label="విఫలమైన జాబ్‌లు" value={data.failedJobs} hint="పరిష్కరించడానికి జాబ్‌లు చూడండి" tone={data.failedJobs > 0 ? 'bad' : 'good'} />
        <Metric label="నిల్వ వినియోగం" value={bytes(data.storageBytes)} hint="అన్ని ప్రచురణలు" />
        <Metric label="ప్రమాదకర స్థితి" value={data.tenants.pastDue + data.tenants.suspended} hint={data.tenants.pastDue + ' పేమెంట్ పెండింగ్ · ' + data.tenants.suspended + ' సస్పెండ్'} tone={data.tenants.suspended > 0 ? 'warn' : undefined} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Panel title="నిర్వహణ షార్ట్‌కట్లు">
          <div className="grid gap-3 sm:grid-cols-2">
            {[['ప్రచురణలు నిర్వహించండి','స్థితి, ప్లాన్, ఇంపర్సనేషన్','/superadmin/tenants'],['ప్లాన్లు, ధరలు','గ్రాహక ప్లాన్లను మార్చండి','/superadmin/plans'],['జాబ్‌లు','విఫలమైన పనులను మళ్లీ నడపండి','/superadmin/jobs'],['ఆడిట్ లాగ్','ప్లాట్‌ఫారమ్ కార్యకలాపాలు','/superadmin/audit']].map(([title, hint, href]) => <Link key={href} href={href} className="rounded-lg border border-white/10 p-4 transition hover:border-emerald-400/40 hover:bg-white/[0.04]"><p className="font-bold">{title}</p><p className="mt-1 text-xs text-white/45">{hint}</p><p className="mt-3 text-xs font-bold text-emerald-400">తెరవండి →</p></Link>)}
          </div>
        </Panel>
        <Panel title="ఇటీవలి కార్యకలాపాలు">
          {data.recentAudit.length ? <ul className="space-y-3">{data.recentAudit.map((item) => <li key={item.id} className="flex items-start gap-3 text-sm"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" /><div className="min-w-0 flex-1"><p className="truncate font-medium">{item.action}</p><p className="text-[11px] text-white/40">{item.entityType} · {new Date(item.createdAt).toLocaleString('te-IN')}</p></div></li>)}</ul> : <p className="py-6 text-center text-xs text-white/40">ఇంకా కార్యకలాపాలు లేవు.</p>}
          <Link href="/superadmin/audit" className="mt-4 block text-center text-xs font-bold text-emerald-400">పూర్తి లాగ్ →</Link>
        </Panel>
      </div>
    </div>
  );
}
