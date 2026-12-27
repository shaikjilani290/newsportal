'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { MenuItem } from '@/lib/types';

export function DesktopNav({ items }: { items: MenuItem[] }) {
  const pathname = usePathname();
  const isActive = (url: string) => {
    const target = url.split('?')[0].split('#')[0];
    if (target === '/') return pathname === '/';
    return pathname === target || pathname.startsWith(target + '/');
  };
  return (
    <div className="flex items-center gap-5">
      {items.map((item) => (
        <Link key={item.url} href={item.url} className={'ed-nav-link whitespace-nowrap' + (isActive(item.url) ? ' is-active' : '')}>
          {item.labelEn?.trim() || item.labelTe}
        </Link>
      ))}
    </div>
  );
}