'use client';
import { useEffect } from 'react';
import { apiBase } from '@/lib/client-api';

/** Fire-and-forget read tracking; failures never affect the reader experience. */
export function ViewTracker({ articleId }: { articleId: string }) {
  useEffect(() => {
    let session = '';
    try {
      session = window.localStorage.getItem('tn_vid') ?? '';
      if (!session) {
        session = crypto.randomUUID();
        window.localStorage.setItem('tn_vid', session);
      }
    } catch {
      session = '';
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(apiBase() + '/public/views', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ articleId, session }),
        signal: controller.signal,
        keepalive: true,
      }).catch(() => undefined);
    }, 1200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [articleId]);
  return null;
}
