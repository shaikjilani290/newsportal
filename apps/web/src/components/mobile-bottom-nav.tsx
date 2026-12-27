'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bookmark, Home, LayoutGrid, MapPin, User } from 'lucide-react';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';

const ITEMS = [
  { href: '/', labelTe: 'హోమ్', labelEn: 'Home', icon: Home },
  { href: '/categories', labelTe: 'విభాగాలు', labelEn: 'Sections', icon: LayoutGrid },
  { href: '/local', labelTe: 'స్థానికం', labelEn: 'Local', icon: MapPin },
  { href: '/bookmarks', labelTe: 'సేవ్', labelEn: 'Saved', icon: Bookmark },
  { href: '/profile', labelTe: 'ప్రొఫైల్', labelEn: 'Profile', icon: User },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  const { prefs } = useMobilePrefs();
  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/'));
  return (
    <nav className="m-bottom-nav md:hidden" data-mobile-nav aria-label={prefs.language === 'en' ? 'Primary navigation' : 'ప్రధాన నావిగేషన్'}>
      {ITEMS.map(({ href, labelTe, labelEn, icon: Icon }) => {
        const active = isActive(href);
        return (
          <Link key={href} href={href} className={'m-nav-item' + (active ? ' is-active' : '')} aria-current={active ? 'page' : undefined}>
            <Icon size={20} strokeWidth={active ? 2.4 : 1.9} />
            <span>{prefs.language === 'en' ? labelEn : labelTe}</span>
          </Link>
        );
      })}
    </nav>
  );
}
