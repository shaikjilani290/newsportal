'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Button, Card, ErrorBox, Input, PageHeader, Spinner, StatusBadge, Textarea } from '@/components/admin/ui';
import { useI18n } from '@/components/admin/i18n-provider';
import { Bell, Send, Smartphone } from 'lucide-react';

interface Overview { subscribers: number; active: number; campaigns: number }
interface Campaign { id: string; title: string; body: string; url: string; status: string; sentCount: number; failedCount: number; createdAt: string; sentAt: string | null }
export default function PushPage() {
  const { t, n, dt } = useI18n();
  const [overview, setOverview] = useState<Overview | null>(null); const [campaigns, setCampaigns] = useState<Campaign[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [title, setTitle] = useState(''); const [body, setBody] = useState(''); const [url, setUrl] = useState('/'); const [sending, setSending] = useState(false);
  const load = useCallback(async () => { try { const [o, c] = await Promise.all([api<Overview>('/admin/push'), api<Campaign[]>('/admin/push/campaigns')]); setOverview(o); setCampaigns(c); } catch (e) { setError(e instanceof Error ? e.message : t('common.loadFailed')); } finally { setLoading(false); } }, [t]);
  useEffect(() => { load(); }, []);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm(t('push.confirmSend'))) return;
    setSending(true); setError(''); setNotice('');
    try {
      const created = await api<Campaign>('/admin/push/campaigns', { method: 'POST', body: JSON.stringify({ title, body, url }) });
      const sent = await api<Campaign>('/admin/push/campaigns/' + created.id + '/send', { method: 'POST' });
      setNotice(t('push.sent', { sent: n(sent.sentCount), failed: n(sent.failedCount) }));
      setTitle(''); setBody(''); await load();
    } catch (err) { setError(err instanceof Error ? err.message : t('push.sendFailed')); } finally { setSending(false); }
  }
  const stats = [
    { label: t('push.subscribers'), value: overview?.subscribers },
    { label: t('push.active'), value: overview?.active },
    { label: t('push.campaigns'), value: overview?.campaigns },
  ];
  return (
    <div>
      <PageHeader title={t('push.title')} subtitle={t('push.subtitle')} />
      {error ? <ErrorBox message={error} /> : null}{notice ? <div className="mb-4 rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</div> : null}
      <div className="mb-5 grid gap-3 sm:grid-cols-3">{stats.map((item) => <Card key={item.label} className="p-4"><p className="text-xs text-muted">{item.label}</p><p className="mt-1 text-2xl font-black">{item.value === undefined ? '—' : n(item.value)}</p></Card>)}</div>
      <div className="grid gap-5 lg:grid-cols-[380px_1fr]"><Card className="h-fit p-4"><h2 className="flex items-center gap-2 font-black"><Bell size={16} className="text-brand" /> {t('push.newNotification')}</h2><form onSubmit={send} className="mt-3 space-y-3"><Input label={t('push.titleField')} required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Breaking: ..." /><Textarea label={t('push.message')} required maxLength={500} rows={3} value={body} onChange={(e) => setBody(e.target.value)} /><Input label={t('push.link')} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="/telugu-news/..." /><Button type="submit" disabled={sending} className="w-full"><Send size={14} className="mr-1 inline" />{sending ? t('push.sending') : t('push.send')}</Button></form><p className="mt-3 text-[11px] leading-5 text-muted">{t('push.hint')}</p></Card>
        <div>{loading ? <Spinner /> : <div className="space-y-3">{campaigns.map((c) => <Card key={c.id} className="p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold">{c.title}</h3><p className="mt-1 text-sm text-muted">{c.body}</p><p className="mt-1 text-[11px] text-neutral-400">{dt(c.createdAt)} · {n(c.sentCount)} / {n(c.failedCount)}</p></div><StatusBadge status={c.status} /></div></Card>)}{!campaigns.length ? <p className="rounded-lg border border-dashed border-line bg-white p-10 text-center text-sm text-muted"><Smartphone className="mx-auto mb-2" /> {t('push.empty')}</p> : null}</div>}</div>
      </div>
    </div>
  );
}
