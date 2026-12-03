import Link from 'next/link';
export const metadata = { title: 'ఆఫ్‌లైన్' };
export default function OfflinePage() {
  return <div className="container-shell grid min-h-[70vh] place-items-center text-center"><div><p className="text-6xl">📰</p><h1 className="mt-4 text-3xl font-black">మీరు ఆఫ్‌లైన్‌లో ఉన్నారు</h1><p className="mt-2 text-muted">ఇంటర్నెట్ కనెక్షన్ తిరిగి వచ్చాక చదవండి. కొన్ని చదివిన పేజీలు క్యాష్‌లో ఉండవచ్చు.</p><Link href="/" className="mt-6 inline-block rounded bg-brand px-5 py-2.5 font-bold text-white">మళ్లీ ప్రయత్నించండి</Link></div></div>;
}
