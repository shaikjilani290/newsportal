'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';
import type { MenuItem } from '@/lib/types';

export function DesktopNav({ items }: { items: MenuItem[] }) {
  const pathname = usePathname();
  const { prefs } = useMobilePrefs();
  const en = prefs.language === 'en';
  const isActive = (url: string) => {
    const target = url.split('?')[0].split('#')[0];
    if (target === '/') return pathname === '/';
    return pathname === target || pathname.startsWith(target + '/');
  };
  const links = [
    { url: '/', label: en ? 'Top stories' : 'ముఖ్యాంశాలు' },
    { url: '/local', label: en ? 'Local' : 'స్థానికం' },
    ...items
      .filter((item) => item.url !== '/local' && !item.url.startsWith('http'))
      .map((item) => ({ url: item.url, label: en ? (item.labelEn?.trim() || item.labelTe) : item.labelTe })),
    { url: '/epaper', label: en ? 'E-paper' : 'ఈ-పేపర్' },
  ];
  return (
    <div className="flex w-full items-center justify-between gap-x-5">
      {links.map((link) => (
        <Link key={link.url} href={link.url} className={'ed-nav-link whitespace-nowrap' + (isActive(link.url) ? ' is-active' : '')}>
          {link.label}
        </Link>
      ))}
    </div>
  );
}