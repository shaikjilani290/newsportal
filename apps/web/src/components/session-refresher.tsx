'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiBase } from '@/lib/client-api';

/**
 * Rendered by the console layouts when the access cookie has expired but the
 * refresh cookie may still be valid. Tries a silent refresh through the
 * same-origin proxy; on success the server layout is re-rendered, otherwise
 * the visitor is sent to the login page with a return path.
 */
export function SessionRefresher({ next }: { next: string }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    fetch(apiBase() + '/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: '{}' })
      .then((res) => {
        if (cancelled) return;
        if (res.ok) router.refresh();
        else {
          setFailed(true);
          router.replace('/login?next=' + encodeURIComponent(next));
        }
      })
      .catch(() => {
        if (cancelled) return;
        setFailed(true);
        router.replace('/login?next=' + encodeURIComponent(next));
      });
    return () => { cancelled = true; };
  }, [next, router]);
  return (
    <div className="grid min-h-screen place-items-center bg-[#f6f2e9]">
      <div className="text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-brand border-t-transparent" />
        <p className="mt-3 text-sm text-muted">{failed ? 'సెషన్ ముగిసింది. లాగిన్‌కు మళ్లుతోంది...' : 'సెషన్ తనిఖీ అవుతోంది...'}</p>
        <Link href={'/login?next=' + encodeURIComponent(next)} className="mt-2 inline-block text-xs font-semibold text-brand">లాగిన్</Link>
      </div>
    </div>
  );
}
