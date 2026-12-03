'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, apiBase, login } from '@/lib/client-api';
import type { AuthUser } from '@/lib/types';

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [needsTotp, setNeedsTotp] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get('google');
    if (status === 'failed') setError('Google సైన్-ఇన్ విఫలమైంది. మళ్లీ ప్రయత్నించండి.');
    if (status === 'cancelled') setError('Google సైన్-ఇన్ రద్దు చేయబడింది.');
    if (status === 'invalid') setError('Google సైన్-ఇన్ అభ్యర్థన చెల్లదు. మళ్లీ ప్రయత్నించండి.');
    api<{ enabled: boolean }>('/auth/google/status').then((value) => setGoogleEnabled(value.enabled)).catch(() => undefined);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setLoading(true); setError('');
    try {
      const result = await login({ email, password, ...(totp ? { totp } : {}) });
      const user = result.user as AuthUser;
      if (user.role === 'super_admin') router.push('/superadmin');
      else if (['tenant_admin', 'editor', 'sub_editor', 'reporter', 'moderator', 'ad_manager', 'subscriber'].includes(user.role)) router.push('/admin');
      else router.push('/account');
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'లాగిన్ విఫలమైంది';
      if (message.includes('authenticator') || message.includes('TOTP') || message.includes('2FA')) setNeedsTotp(true);
      setError(message); setLoading(false);
    }
  }
  return (
    <form onSubmit={submit} className="rounded-lg border border-line bg-white p-6 shadow-card">
      {error ? <p role="alert" className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      <label htmlFor="login-email" className="block text-xs font-bold uppercase tracking-wider text-muted">ఇమెయిల్</label>
      <input id="login-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded border border-line px-3 py-2.5 outline-none focus:border-brand" placeholder="you@publication.com" />
      <label htmlFor="login-password" className="mt-4 block text-xs font-bold uppercase tracking-wider text-muted">పాస్‌వర్డ్</label>
      <input id="login-password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded border border-line px-3 py-2.5 outline-none focus:border-brand" placeholder="••••••••" />
      {needsTotp ? <><label htmlFor="login-totp" className="mt-4 block text-xs font-bold uppercase tracking-wider text-muted">ఆథెంటికేటర్ కోడ్</label><input id="login-totp" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={totp} onChange={(e) => setTotp(e.target.value)} className="mt-1 w-full rounded border border-line px-3 py-2.5 tracking-[0.5em] outline-none focus:border-brand" placeholder="123456" /></> : null}
      <button disabled={loading} className="mt-5 w-full rounded bg-brand py-3 font-bold text-white disabled:opacity-60">{loading ? 'సైన్ ఇన్...' : 'సైన్ ఇన్'}</button>
      {googleEnabled ? <><div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wider text-muted"><span className="h-px flex-1 bg-line" />లేదా<span className="h-px flex-1 bg-line" /></div><a href={apiBase() + '/auth/google/start?return_to=' + encodeURIComponent(new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search).get('next') ?? '/account')} className="flex w-full items-center justify-center gap-2 rounded border border-line py-2.5 text-sm font-semibold transition hover:border-brand"><span className="font-black text-[#4285F4]">G</span> Googleతో కొనసాగండి</a></> : null}
        <div className="mt-4 flex items-center justify-between text-xs text-muted"><span>కుకీలు అవసరం</span><a href="/account" className="font-semibold text-brand">రీడర్ ఖాతా</a></div>
    </form>
  );
}