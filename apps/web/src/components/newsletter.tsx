'use client';
import { useState } from 'react';
import { api } from '@/lib/client-api';
import { Mail } from 'lucide-react';
import { useLang } from '@/components/lang-text';

export function NewsletterBox({ enabled = true, variant = 'card', title }: { enabled?: boolean; variant?: 'card' | 'editorial'; title?: string }) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const lang = useLang();
  if (!enabled) return null;
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setState('loading');
    try {
      const result = await api<{ message: string }>('/public/newsletter', { method: 'POST', body: JSON.stringify({ email }) });
      setMessage(result.message); setState('done'); setEmail('');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'చందా విఫలమైంది'); setState('error'); }
  }
  const rootClass = variant === 'editorial'
    ? 'es-newsletter'
    : 'rounded-lg border border-line bg-white p-5 shadow-card';
  return (
    <section className={rootClass}>
      <div className="flex items-center gap-2 text-brand"><Mail size={18} /><h3 className="text-lg font-bold text-ink">{title ?? 'తాజా వార్తలు మీ ఇన్‌బాక్స్‌లో'}</h3></div>
      <p className="mt-1 text-sm text-muted">
        {lang === 'en'
          ? 'Daily headlines and your district news. Unsubscribe anytime.'
          : 'రోజు ముఖ్యాంశాలు, మీ జిల్లా వార్తలు. ఎప్పుడైనా అన్‌సబ్‌స్క్రైబ్ చేసుకోవచ్చు.'}
      </p>
      <form onSubmit={submit} className="mt-4 flex gap-2">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={lang === 'en' ? 'Your email' : 'మీ ఇమెయిల్'} className="min-w-0 flex-1 rounded-md border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-brand" />
        <button disabled={state === 'loading'} className="rounded-md bg-brand px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{state === 'loading' ? '...' : (lang === 'en' ? 'Subscribe' : 'చందా')}</button>
      </form>
      {message ? <p className={'mt-2 text-xs ' + (state === 'error' ? 'text-red-700' : 'text-green-700')}>{message}</p> : null}
    </section>
  );
}
