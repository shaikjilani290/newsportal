'use client';
import { usePathname, useRouter } from 'next/navigation';
import type { District } from '@/lib/types';

export function LocationSelect({ districts }: { districts: District[] }) {
  const router = useRouter();
  const pathname = usePathname() ?? '';
  const current = pathname.startsWith('/district/') ? pathname.split('/')[2] ?? '' : '';
  return (
    <select
      aria-label="Location"
      className="ed-loc-select"
      value={current}
      onChange={(event) => {
        const value = event.target.value;
        router.push(value ? '/district/' + value : '/');
      }}
    >
      <option value="">All locations</option>
      {districts.map((district) => <option key={district.id} value={district.slug}>{district.name}</option>)}
    </select>
  );
}
