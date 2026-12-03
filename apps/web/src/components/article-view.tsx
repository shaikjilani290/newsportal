'use client';
import { useEffect } from 'react';
import { api } from '@/lib/client-api';
export function ArticleView({ id }: { id: string }) {
  useEffect(() => {
    const key = 'viewed:' + id;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    const timer = window.setTimeout(() => { api('/public/articles/' + id + '/view', { method: 'POST', retry: false }).catch(() => undefined); }, 2500);
    return () => window.clearTimeout(timer);
  }, [id]);
  return null;
}
