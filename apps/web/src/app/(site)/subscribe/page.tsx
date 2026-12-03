'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, currentUser } from '@/lib/client-api';
import type { AuthUser } from '@/lib/types';
import { BadgeCheck, Check, CreditCard, Loader2, Lock } from 'lucide-react';

interface Plan { code: string; name: string; amount: number; days: number; description: string }
interface PlansPayload { mockMode: boolean; keyId: string; currency: string; plans: Plan[] }
interface Checkout { paymentId: string; orderId: string; amount: number; keyId: string; mockMode: boolean; plan: Plan; mockSignature: string | null; prefill: { name: string; email: string } }
declare global {
  interface Window { Razorpay?: new (options: Record<string, unknown>) => { open(): void } }
}

function loadRazorpay(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function SubscribePage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [data, setData] = useState<PlansPayload | null>(null);
  const [selected, setSelected] = useState('quarterly');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sub, setSub] = useState<{ active: boolean; subscription: { endsAt: string } | null } | null>(null);

  useEffect(() => {
    currentUser().then(async (current) => {
      setUser(current);
      if (!current) return;
      const [plans, subscription] = await Promise.allSettled([api<PlansPayload>('/reader/payments/plans'), api<{ active: boolean; subscription: { endsAt: string } | null }>('/reader/subscription')]);
      if (plans.status === 'fulfilled') setData(plans.value);
      if (subscription.status === 'fulfilled') setSub(subscription.value);
    });
  }, []);

  async function completeMock(checkout: Checkout) {
    if (!checkout.mockSignature) throw new Error('Mock payment signature missing');
    await api('/reader/payments/verify', {
      method: 'POST',
      body: JSON.stringify({ razorpay_order_id: checkout.orderId, razorpay_payment_id: 'pay_mock_' + Date.now(), razorpay_signature: checkout.mockSignature }),
    });
    setNotice('చెల్లింపు విజయవంతం. ప్రీమియం యాక్టివేట్ అయింది.');
    setTimeout(() => router.push('/account'), 900);
  }

  async function pay() {
    if (!user) { router.push('/login?next=/subscribe'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const checkout = await api<Checkout>('/reader/payments/checkout', { method: 'POST', body: JSON.stringify({ planCode: selected }) });
      if (checkout.mockMode) { await completeMock(checkout); return; }
      const loaded = await loadRazorpay();
      if (!loaded || !window.Razorpay) throw new Error('Razorpay checkout could not be loaded');
      const instance = new window.Razorpay({
        key: checkout.keyId,
        amount: checkout.amount,
        currency: 'INR',
        name: 'ప్రీమియం సబ్‌స్క్రిప్షన్',
        description: checkout.plan.name,
        order_id: checkout.orderId,
        prefill: checkout.prefill,
        theme: { color: '#b91c1c' },
        handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            await api('/reader/payments/verify', { method: 'POST', body: JSON.stringify(response) });
            setNotice('చెల్లింపు విజయవంతం. ప్రీమియం యాక్టివేట్ అయింది.');
            setTimeout(() => router.push('/account'), 900);
          } catch (err) { setError(err instanceof Error ? err.message : 'ధృవీకరణ విఫలమైంది'); }
          finally { setBusy(false); }
        },
        modal: { ondismiss: () => { setBusy(false); setError('చెల్లింపు రద్దు చేయబడింది.'); } },
      });
      instance.open();
    } catch (err) { setError(err instanceof Error ? err.message : 'చెల్లింపు ప్రారంభించలేకపోయాం'); setBusy(false); }
  }

  if (!data) return <div className="container-shell py-16"><div className="skeleton mx-auto h-72 max-w-4xl rounded-xl" /></div>;

  return (
    <div className="container-shell py-12">
      <div className="mx-auto max-w-5xl text-center">
        <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-3 py-1 text-xs font-bold text-brand"><Lock size={13} /> ప్రీమియం సభ్యత్వం</span>
        <h1 className="mt-4 text-3xl font-black md:text-4xl">ఆటంకాలు లేని పాఠక అనుభవం</h1>
        <p className="mx-auto mt-3 max-w-2xl text-muted">ప్రకటనలు లేని పాఠాలు, పూర్తి E-Paper ఆర్కైవ్ మరియు ప్రత్యేక విశ్లేషణలు. ఎప్పుడైనా రద్దు చేసుకోవచ్చు.</p>
        {sub?.active ? <p className="mt-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">మీ సబ్‌స్క్రిప్షన్ {new Date(sub.subscription?.endsAt ?? '').toLocaleDateString('te-IN')} వరకు యాక్టివ్‌గా ఉంది. కొత్త ప్లాన్ కొనుగోలు చేస్తే ఇది పొడిగించబడుతుంది.</p> : null}
      </div>
      <div className="mt-9 grid gap-4 md:grid-cols-3">
        {data.plans.map((plan) => {
          const active = selected === plan.code;
          return (
            <button key={plan.code} onClick={() => setSelected(plan.code)} className={'relative rounded-xl border-2 bg-white p-6 text-left transition ' + (active ? 'border-brand shadow-lg' : 'border-line hover:border-neutral-300')}>
              {plan.code === 'quarterly' ? <span className="absolute -top-3 right-4 rounded-full bg-brand px-3 py-1 text-[10px] font-bold text-white">అత్యధికంగా ఎంపిక</span> : null}
              <div className="flex items-center justify-between"><h2 className="font-black">{plan.name}</h2>{active ? <BadgeCheck className="text-brand" size={20} /> : <span className="h-5 w-5 rounded-full border border-line" />}</div>
              <p className="mt-3 text-3xl font-black">₹{(plan.amount / 100).toLocaleString('te-IN')}<span className="text-sm font-medium text-muted"> / {plan.days} రోజులు</span></p>
              <p className="mt-2 min-h-10 text-sm text-muted">{plan.description}</p>
              <ul className="mt-4 space-y-2 text-sm">
                {['పూర్తి E-Paper ఎడిషన్లు', 'ప్రకటనలు లేని పాఠం', 'ప్రీమియం ఆర్కైవ్', 'ప్రత్యేక రాజకీయ విశ్లేషణలు'].map((feature) => <li key={feature} className="flex gap-2"><Check size={16} className="mt-0.5 text-green-700" />{feature}</li>)}
              </ul>
            </button>
          );
        })}
      </div>
      {error ? <p className="mx-auto mt-5 max-w-lg rounded border border-red-200 bg-red-50 p-3 text-center text-sm text-red-800">{error}</p> : null}
      {notice ? <p className="mx-auto mt-5 max-w-lg rounded border border-green-200 bg-green-50 p-3 text-center text-sm text-green-800">{notice}</p> : null}
      <div className="mx-auto mt-7 max-w-md text-center">
        <button onClick={pay} disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-6 py-3.5 font-black text-white disabled:opacity-60">{busy ? <Loader2 className="animate-spin" size={18} /> : <CreditCard size={18} />}{busy ? 'చెల్లింపు జరుగుతోంది...' : user ? 'సురక్షితంగా చెల్లించండి' : 'లాగిన్ అయి చెల్లించండి'}</button>
        {data.mockMode ? <p className="mt-3 text-xs text-amber-700">డెమో మోడ్: నిజమైన డబ్బు వసూలు జరగదు. Razorpay keys సెట్ చేసిన తర్వాత లైవ్ చెల్లింపులు పనిచేస్తాయి.</p> : <p className="mt-3 text-xs text-muted">Razorpay ద్వారా సురక్షిత చెల్లింపు. UPI, కార్డు, నెట్ బ్యాంకింగ్ అంగీకరించబడతాయి.</p>}
        <p className="mt-4 text-xs text-muted">కొనసాగించడం ద్వారా మీరు <Link href="/pages/terms" className="underline">నిబంధనలు</Link> మరియు <Link href="/pages/privacy" className="underline">గోప్యతా విధానం</Link> అంగీకరిస్తున్నారు.</p>
      </div>
    </div>
  );
}
