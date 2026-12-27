import Link from 'next/link';
import type { TenantPublicConfig } from '@/lib/types';
import { Logo } from './logo';

export function Footer({ config }: { config: TenantPublicConfig }) {
  const s = config.tenant.settings;
  return (
    <footer className="mt-16 hidden border-t-4 border-brand bg-[#17140f] text-[#efe8da] md:block">
      <div className="container-shell grid gap-10 py-12 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="brightness-150"><Logo branding={config.tenant.branding} settings={s} /></div>
          <p className="mt-5 max-w-md text-sm leading-7 text-[#bdb4a4]">{s.aboutTe ?? 'స్థానిక వార్తలకు ప్రాధాన్యం ఇచ్చే స్వతంత్ర డిజిటల్ పత్రిక.'}</p>
          <p className="mt-3 text-xs text-[#8f8678]">{s.addressTe ?? 'హైదరాబాద్, తెలంగాణ'}</p>
        </div>
        <div>
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-accent">విభాగాలు</h3>
          <ul className="space-y-2 text-sm text-[#c9c0b1]">
            {config.categories.slice(0, 7).map((c) => <li key={c.id}><Link className="hover:text-white" href={'/category/' + c.slug}>{c.nameTe}</Link></li>)}
          </ul>
        </div>
        <div>
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-accent">సమాచారం</h3>
          <ul className="space-y-2 text-sm text-[#c9c0b1]">
            <li><Link className="hover:text-white" href="/pages/about">మా గురించి</Link></li>
            <li><Link className="hover:text-white" href="/pages/contact">సంప్రదించండి</Link></li>
            <li><Link className="hover:text-white" href="/pages/privacy">గోప్యతా విధానం</Link></li>
            <li><Link className="hover:text-white" href="/pages/terms">నిబంధనలు</Link></li>
            <li><Link className="hover:text-white" href="/account">నా ఖాతా</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-shell flex flex-col justify-between gap-2 py-4 text-xs text-[#8f8678] md:flex-row">
          <span>© {new Date().getFullYear()} {s.siteNameTe ?? config.tenant.name}. అన్ని హక్కులు కలవు.</span>
          <span>తెలుగు వార్తలు · ఈ-పేపర్ · స్పాట్ న్యూస్</span>
        </div>
      </div>
    </footer>
  );
}
