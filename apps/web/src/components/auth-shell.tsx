import Link from 'next/link';
import type { ReactNode } from 'react';

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="container-shell grid min-h-[70vh] items-center gap-10 py-12 md:grid-cols-2">
      <div className="hidden rounded-xl bg-[#1b1712] p-10 text-white md:block">
        <span className="grid h-10 w-10 place-items-center rounded bg-brand text-lg font-black">వా</span>
        <h1 className="mt-8 text-4xl font-black leading-tight">నిజమైన వార్తలు,<br /><span className="text-amber-300">మీ ఊరి నుంచి.</span></h1>
        <p className="mt-4 max-w-sm text-sm leading-7 text-white/60">రాజకీయం, జిల్లాలు, సినిమా, క్రీడలు, వ్యాపారం — తెలుగులో వేగవంతమైన కవరేజ్.</p>
        <div className="mt-10 grid grid-cols-3 gap-3 border-t border-white/10 pt-6 text-center"><div><p className="text-2xl font-black">24/7</p><p className="text-[10px] uppercase tracking-widest text-white/50">వార్తలు</p></div><div><p className="text-2xl font-black">33</p><p className="text-[10px] uppercase tracking-widest text-white/50">జిల్లాలు</p></div><div><p className="text-2xl font-black">PWA</p><p className="text-[10px] uppercase tracking-widest text-white/50">యాప్</p></div></div>
      </div>
      <div className="mx-auto w-full max-w-md">
        <Link href="/" className="text-sm font-bold text-brand">← హోమ్‌కు</Link>
        <h2 className="mt-6 text-3xl font-black">{title}</h2>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
        <div className="mt-6">{children}</div>
        {footer ? <div className="mt-5 text-sm text-muted">{footer}</div> : null}
      </div>
    </div>
  );
}
