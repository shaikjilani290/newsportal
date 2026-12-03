import Link from 'next/link';
import { ArrowRight, BarChart3, BookOpen, Check, Globe2, Layers, Radio, ShieldCheck, Smartphone, Zap } from 'lucide-react';

const features = [
  { icon: Layers, title: 'బహుళ ప్రచురణలు', text: 'ఒకే ప్లాట్‌ఫారమ్ నుంచి అనేక పత్రికలు. ప్రతి పత్రికకు స్వంత డొమైన్, బ్రాండింగ్, టీమ్.' },
  { icon: Radio, title: 'స్పాట్ న్యూస్', text: 'క్షణికాంశాలను వేగంగా ప్రచురించండి. మోడరేషన్, బ్రేకింగ్ టికర్, పుష్ నోటిఫికేషన్లు.' },
  { icon: BookOpen, title: 'ఈ-పేపర్', text: 'PDF అప్‌లోడ్ చేయండి. పేజీలు ఆటోమేటిక్‌గా WebPగా మారి, జూమ్ చేసి చదవవచ్చు.' },
  { icon: Smartphone, title: 'PWA + పుష్', text: 'యాప్ స్టోర్ అవసరం లేదు. ఇన్‌స్టాల్ చేయదగిన యాప్, ప్రతి పత్రికకు ప్రత్యేక పుష్ నోటిఫికేషన్లు.' },
  { icon: BarChart3, title: 'ఎడిటర్ డ్యాష్‌బోర్డ్', text: 'వార్తలు, మీడియా, రీడర్లు, ప్రకటనలు, రాబడి — ఒకే చోట.' },
  { icon: ShieldCheck, title: 'భద్రత, నియంత్రణ', text: 'పాత్రల ఆధారిత అనుమతులు, 2FA, ఆడిట్ లాగ్, టెనెంట్ ఐసోలేషన్.' },
];
const plans = [
  { name: 'స్టార్టర్', price: '₹1,499', text: 'చిన్న సంపాదకీయ బృందాలకు', items: ['8 స్టాఫ్ సీట్లు', '10 GB స్టోరేజ్', '1 కస్టమ్ డొమైన్', 'నెలకు 1,000 వార్తలు'] },
  { name: 'గ్రోత్', price: '₹3,999', text: 'పెరుగుతున్న ప్రచురణలకు', items: ['25 స్టాఫ్ సీట్లు', '40 GB స్టోరేజ్', '3 డొమైన్లు', 'ఈ-పేపర్ + పుష్', 'వైట్ లేబుల్'], featured: true },
  { name: 'పబ్లిషర్', price: '₹8,999', text: 'పెద్ద మీడియా సంస్థలకు', items: ['100 సీట్లు', '150 GB స్టోరేజ్', '10 డొమైన్లు', 'ప్రాధాన్యత మద్దతు'] },
];

export function PlatformLanding() {
  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line bg-white/90 backdrop-blur">
        <div className="container-shell flex items-center justify-between py-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded bg-brand text-lg font-black text-white">వా</span>
            <span className="text-xl font-black">వార్తా ప్లాట్‌ఫారమ్</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium md:flex"><a href="#features">లక్షణాలు</a><a href="#pricing">ధరలు</a><a href="/pages/about">మా గురించి</a></nav>
          <div className="flex items-center gap-2"><Link href="/login" className="rounded-md border border-line px-3 py-2 text-sm font-semibold">లాగిన్</Link><Link href="/register" className="rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white">ప్రారంభించండి</Link></div>
        </div>
      </header>
      <section className="paper-grain relative overflow-hidden border-b border-line">
        <div className="container-shell grid gap-10 py-16 md:grid-cols-2 md:py-24">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full border border-brand/20 bg-brand/5 px-3 py-1 text-xs font-bold text-brand"><Zap size={12} /> తెలుగు వార్తా ప్రచురణకు సిద్ధం</span>
            <h1 className="mt-5 text-4xl font-black leading-[1.15] md:text-6xl">మీ వార్తా సంస్థను<br /><span className="text-brand">డిజిటల్‌గా</span> నడపండి.</h1>
            <p className="mt-5 max-w-lg text-lg leading-8 text-muted">వార్తలు, స్పాట్ న్యూస్, ఈ-పేపర్, పుష్ నోటిఫికేషన్లు, రీడర్ సబ్‌స్క్రిప్షన్లు — తెలుగు మొదటగా రూపొందించిన పూర్తి న్యూస్‌రూమ్ ప్లాట్‌ఫారమ్.</p>
            <div className="mt-7 flex flex-wrap gap-3"><Link href="/register" className="flex items-center gap-2 rounded-md bg-brand px-5 py-3 font-bold text-white shadow-lg shadow-brand/20">ఉచిత ట్రయల్ ప్రారంభించండి <ArrowRight size={17} /></Link><Link href="http://demo.localtest.me:3000" className="rounded-md border border-line bg-white px-5 py-3 font-bold">డెమో చూడండి</Link></div>
            <p className="mt-3 text-xs text-muted">14 రోజులు ఉచితం · క్రెడిట్ కార్డ్ అవసరం లేదు</p>
          </div>
          <div className="relative">
            <div className="rounded-xl border border-line bg-white p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-line pb-3"><span className="text-sm font-black text-brand">డెమో వార్త</span><span className="rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">లైవ్</span></div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <div className="col-span-2 h-36 rounded bg-gradient-to-br from-red-800 to-amber-500" />
                <div className="space-y-2"><div className="h-16 rounded bg-neutral-200" /><div className="h-16 rounded bg-neutral-200" /></div>
              </div>
              <div className="mt-4 space-y-2"><div className="h-3 w-4/5 rounded bg-neutral-300" /><div className="h-3 w-3/5 rounded bg-neutral-200" /></div>
              <div className="mt-4 grid grid-cols-3 gap-2">{[1, 2, 3].map((n) => <div key={n} className="h-20 rounded bg-neutral-100" />)}</div>
            </div>
            <div className="absolute -bottom-4 -left-4 rounded-lg border border-line bg-white px-4 py-3 shadow-xl"><p className="text-xs text-muted">ఈ నెల రాబడి</p><p className="text-xl font-black text-green-700">₹42,800</p></div>
          </div>
        </div>
      </section>
      <section id="features" className="container-shell py-16">
        <h2 className="text-center text-3xl font-black">న్యూస్‌రూమ్‌కు కావాల్సినవి అన్నీ</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-muted">వార్తా సేకరణ నుంచి ప్రచురణ, రాబడి వరకు ఒకే వేదిక.</p>
        <div className="mt-10 grid gap-5 md:grid-cols-3">{features.map((f) => <div key={f.title} className="rounded-lg border border-line bg-white p-6"><f.icon size={24} className="text-brand" /><h3 className="mt-4 text-lg font-bold">{f.title}</h3><p className="mt-2 text-sm leading-6 text-muted">{f.text}</p></div>)}</div>
      </section>
      <section id="pricing" className="border-y border-line bg-white py-16">
        <div className="container-shell">
          <h2 className="text-center text-3xl font-black">మీ సంస్థ పరిమాణానికి తగిన ప్లాన్</h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">{plans.map((p) => <div key={p.name} className={'relative rounded-xl border bg-paper p-6 ' + (p.featured ? 'border-brand shadow-xl' : 'border-line')}>{p.featured ? <span className="absolute -top-3 left-6 rounded bg-brand px-2 py-1 text-[10px] font-bold text-white">అత్యధికంగా ఎంపిక</span> : null}<h3 className="text-lg font-bold">{p.name}</h3><p className="text-xs text-muted">{p.text}</p><p className="mt-4 text-3xl font-black">{p.price}<span className="text-sm font-normal text-muted">/నెల</span></p><ul className="mt-5 space-y-2 text-sm">{p.items.map((i) => <li key={i} className="flex items-center gap-2"><Check size={15} className="text-green-700" />{i}</li>)}</ul><Link href="/register" className={'mt-6 block rounded-md py-2.5 text-center text-sm font-bold ' + (p.featured ? 'bg-brand text-white' : 'border border-line bg-white')}>ఎంచుకోండి</Link></div>)}</div>
        </div>
      </section>
      <section className="container-shell flex flex-col items-center justify-between gap-6 py-16 md:flex-row">
        <div><h2 className="text-2xl font-black">ఈరోజే మీ డిజిటల్ పత్రికను ప్రారంభించండి</h2><p className="mt-1 text-muted">సెటప్ 10 నిమిషాలు. తెలుగు సపోర్ట్.</p></div>
        <Link href="/register" className="rounded-md bg-brand px-6 py-3 font-bold text-white">ఉచితంగా ప్రారంభించండి</Link>
      </section>
      <footer className="border-t border-line bg-white py-6"><div className="container-shell flex items-center justify-between text-xs text-muted"><span>© {new Date().getFullYear()} వార్తా ప్లాట్‌ఫారమ్</span><span className="flex items-center gap-1"><Globe2 size={13} /> తెలుగు · English</span></div></footer>
    </div>
  );
}
