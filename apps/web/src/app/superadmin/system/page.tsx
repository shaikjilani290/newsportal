'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Metric, Panel } from '@/components/superadmin/superadmin-shell';
import { Spinner } from '@/components/admin/ui';

interface Health { database: boolean; storage: { driver: string }; queue: { driver?: string; waiting: number; active: number; failed: number }; uptime: number; node: string }

export default function SuperadminSystemPage() {
  const [health, setHealth] = useState<Health | null>(null); const [error, setError] = useState('');
  useEffect(() => { const run = () => api<Health>('/superadmin/health').then(setHealth).catch((e) => setError(e instanceof Error ? e.message : 'ఆరోగ్య సమాచారం రాలేదు')); run(); const timer = setInterval(run, 30000); return () => clearInterval(timer); }, []);
  if (error) return <div className="rounded border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-200">{error}</div>;
  if (!health) return <Spinner label="వ్యవస్థ స్థితి తనిఖీ అవుతోంది..." />;
  const hours = Math.floor(health.uptime / 3600);
  return <div>
    <div className="mb-6"><h1 className="text-2xl font-black md:text-3xl">వ్యవస్థ ఆరోగ్యం</h1><p className="mt-1 text-sm text-white/50">30 సెకన్లకు ఒకసారి స్వయంచాలకంగా రిఫ్రెష్ అవుతుంది.</p></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="డేటాబేస్" value={health.database ? 'సరిగ్గా ఉంది' : 'సమస్య'} tone={health.database ? 'good' : 'bad'} />
      <Metric label="నిల్వ డ్రైవర్" value={health.storage.driver} />
      <Metric label="క్యూ డ్రైవర్" value={health.queue.driver ?? 'mysql'} hint={health.queue.waiting + ' నిరీక్షణ · ' + health.queue.active + ' ప్రాసెసింగ్'} />
      <Metric label="అప్‌టైమ్" value={hours + ' గం'} hint={'Node ' + health.node} />
    </div>
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      <Panel title="పనితీరు సూచనలు"><ul className="space-y-2 text-sm text-white/60"><li className="flex justify-between border-b border-white/5 pb-2"><span>విఫలమైన జాబ్‌లు</span><b className={health.queue.failed ? 'text-red-300' : 'text-emerald-300'}>{health.queue.failed}</b></li><li className="flex justify-between border-b border-white/5 pb-2"><span>నిరీక్షణ జాబ్‌లు</span><b>{health.queue.waiting}</b></li><li className="flex justify-between"><span>ప్రాసెసింగ్ జాబ్‌లు</span><b>{health.queue.active}</b></li></ul></Panel>
      <Panel title="డిప్లాయ్ గైడ్"><ol className="list-decimal space-y-2 pl-5 text-sm text-white/60"><li>Redis, Meilisearch కాన్ఫిగర్ చేయాలంటే RUNBOOK.md చూడండి.</li><li>cPanel స్టోరేజ్ గేట్‌వేకు <span className="font-mono text-xs">tools/storage-gateway</span> ప్యాకేజీని అప్‌లోడ్ చేయండి.</li><li>బ్యాకప్, డిజాస్టర్ రికవరీ దశలు RUNBOOK.md లో క్రమబద్ధీకరించబడ్డాయి.</li></ol></Panel>
    </div>
  </div>;
}
