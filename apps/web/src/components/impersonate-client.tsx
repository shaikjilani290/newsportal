'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client-api';

export function ImpersonateClient({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState('');
  useEffect(() => {
    if (!token) { setError('టోకెన్ లేదు'); return; }
    api('/auth/impersonate', { method: 'POST', body: JSON.stringify({ token }), retry: false })
      .then(() => { router.push('/admin'); router.refresh(); })
      .catch((e) => setError(e instanceof Error ? e.message : 'ప్రవేశం విఫలమైంది'));
  }, [token, router]);
  return <div className="container-shell py-24 text-center">{error ? <><h1 className="text-2xl font-black">ప్రవేశం సాధ్యం కాలేదు</h1><p className="mt-2 text-sm text-red-700">{error}</p></> : <p className="text-muted">న్యూస్‌రూమ్‌లోకి ప్రవేశిస్తోంది...</p>}</div>;
}
