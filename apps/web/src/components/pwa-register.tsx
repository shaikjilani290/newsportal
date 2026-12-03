'use client';
import { useEffect } from 'react';

export function PwaRegister({ tenantSlug }: { tenantSlug: string }) {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const register = () => navigator.serviceWorker.register('/sw.js?tenant=' + encodeURIComponent(tenantSlug)).catch(() => undefined);
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, [tenantSlug]);
  return null;
}
