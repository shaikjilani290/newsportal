'use client';
import { useState } from 'react';
import { api } from '@/lib/client-api';

interface SignupResult { tenant: { slug: string; name: string }; admin: { email: string }; plan: { code: string }; url: string }

export function SignupForm() {
  const [form, setForm] = useState({ organization: '', slug: '', adminName: '', adminEmail: '', password: '', language: 'te', theme: 'classic' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SignupResult | null>(null);
  function update(key: string, value: string) {
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (key === 'organization' && (!current.slug || current.slug === slugifyClient(current.organization))) next.slug = slugifyClient(value);
      if (key === 'organization' && !current.adminName) next.adminName = value.replace(/[^\p{L}\p{N} ]/gu, '').trim().slice(0, 80) + ' ఎడిటర్';
      return next;
    });
  }
  function slugifyClient(value: string): string {
    return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setLoading(true); setError('');
    try { const data = await api<SignupResult>('/public/signup', { method: 'POST', body: JSON.stringify(form), retry: false }); setResult(data); }
    catch (err) { setError(err instanceof Error ? err.message : 'నమోదు విఫలమైంది'); }
    finally { setLoading(false); }
  }
  if (result) {
    const url = result.url.replace('https://', window.location.protocol + '//');
    return <div className="rounded-lg border border-green-200 bg-green-50 p-6"><h3 className="text-xl font-black text-green-900">మీ న్యూస్‌రూమ్ సిద్ధమైంది!</h3><p className="mt-2 text-sm leading-6 text-green-900/80">{result.tenant.name} విజయవంతంగా సృష్టించబడింది. మీ అడ్మిన్ ఖాతాతో సైన్ ఇన్ చేయండి.</p><p className="mt-3 text-sm"><span className="font-bold">ఇమెయిల్:</span> {result.admin.email}</p><a href={url + '/login'} className="mt-5 block rounded bg-green-800 py-3 text-center font-bold text-white">న్యూస్‌రూమ్‌కు వెళ్లండి</a></div>;
  }
  return (
    <form onSubmit={submit} className="rounded-lg border border-line bg-white p-5 shadow-card">
      {error ? <p role="alert" className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      <div className="grid gap-4">
        <div><label className="block text-xs font-bold uppercase tracking-wider text-muted">పత్రిక పేరు</label><input required minLength={2} maxLength={120} value={form.organization} onChange={(e) => update('organization', e.target.value)} className="mt-1 w-full rounded border border-line px-3 py-2.5 outline-none focus:border-brand" placeholder="ఉదా. సత్య వార్త" /></div>
        <div><label className="block text-xs font-bold uppercase tracking-wider text-muted">వెబ్ చిరునామా</label><div className="mt-1 flex items-center rounded border border-line focus-within:border-brand"><input required pattern="[a-z0-9](?:[a-z0-9-]*[a-z0-9])?" minLength={3} maxLength={50} value={form.slug} onChange={(e) => update('slug', e.target.value.toLowerCase())} className="min-w-0 flex-1 rounded-l px-3 py-2.5 outline-none" placeholder="satya-vartha" /><span className="border-l border-line bg-paper px-2 py-2.5 text-xs text-muted">.{process.env.NEXT_PUBLIC_PLATFORM_DOMAIN ?? 'localtest.me'}</span></div></div>
        <div className="grid gap-4 sm:grid-cols-2"><div><label className="block text-xs font-bold uppercase tracking-wider text-muted">ఎడిటర్ పేరు</label><input required minLength={2} maxLength={100} value={form.adminName} onChange={(e) => update('adminName', e.target.value)} className="mt-1 w-full rounded border border-line px-3 py-2.5 outline-none focus:border-brand" /></div><div><label className="block text-xs font-bold uppercase tracking-wider text-muted">ఇమెయిల్</label><input required type="email" value={form.adminEmail} onChange={(e) => update('adminEmail', e.target.value)} className="mt-1 w-full rounded border border-line px-3 py-2.5 outline-none focus:border-brand" /></div></div>
        <div><label className="block text-xs font-bold uppercase tracking-wider text-muted">పాస్‌వర్డ్</label><input required type="password" autoComplete="new-password" minLength={10} value={form.password} onChange={(e) => update('password', e.target.value)} className="mt-1 w-full rounded border border-line px-3 py-2.5 outline-none focus:border-brand" placeholder="పెద్ద/చిన్న అక్షరాలు, సంఖ్య, చిహ్నం" /><p className="mt-1 text-[11px] text-muted">కనీసం 10 అక్షరాలు, ఒక పెద్ద అక్షరం, ఒక సంఖ్య, ఒక చిహ్నం.</p></div>
        <div><label className="block text-xs font-bold uppercase tracking-wider text-muted">థీమ్</label><select value={form.theme} onChange={(e) => update('theme', e.target.value)} className="mt-1 w-full rounded border border-line px-3 py-2.5 outline-none focus:border-brand"><option value="classic">క్లాసిక్ డైలీ</option><option value="modern">మోడరన్ తెలుగు</option><option value="midnight">మిడ్‌నైట్ న్యూస్‌రూమ్</option></select></div>
      </div>
      <button disabled={loading} className="mt-5 w-full rounded bg-brand py-3 font-bold text-white disabled:opacity-60">{loading ? 'సృష్టిస్తోంది...' : 'ఉచిత ట్రయల్ ప్రారంభించండి'}</button>
      <p className="mt-3 text-[11px] leading-5 text-muted">కొనసాగించడం ద్వారా మీరు సేవా నిబంధనలు, గోప్యతా విధానానికి అంగీకరిస్తారు.</p>
    </form>
  );
}
