'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, currentUser } from '@/lib/client-api';
import {
  ACTIVE_SLUG_KEY, DEFAULT_PREFS, normalizePrefs, prefsKey, readPrefs, resolveTheme, writePrefs,
  type MobilePrefs,
} from '@/lib/mobile-prefs';
import type { AuthUser } from '@/lib/types';

interface MobilePrefsContextValue {
  slug: string;
  prefs: MobilePrefs;
  hydrated: boolean;
  user: AuthUser | null;
  setPrefs: (next: MobilePrefs | ((current: MobilePrefs) => MobilePrefs)) => void;
  updatePrefs: (patch: Partial<MobilePrefs>) => void;
  toggleTheme: () => void;
  toggleView: () => void;
  toggleLanguage: () => void;
  refreshUser: () => Promise<AuthUser | null>;
  syncing: boolean;
  syncError: string | null;
}

const MobilePrefsContext = createContext<MobilePrefsContextValue | null>(null);

function readCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.split('; ').find((row) => row.startsWith(name + '='));
  return match ? match.slice(name.length + 1) : '';
}

function hasSessionHint(): boolean {
  return Boolean(readCookie('tn_csrf'));
}

function applyScheme(prefs: MobilePrefs): void {
  if (typeof document === 'undefined') return;
  const prefersDark = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.tnScheme = resolveTheme(prefs.theme, prefersDark);
}

function measureShell(): void {
  if (typeof document === 'undefined') return;
  const header = document.querySelector<HTMLElement>('[data-mobile-header]');
  const nav = document.querySelector<HTMLElement>('[data-mobile-nav]');
  const top = header ? Math.round(header.getBoundingClientRect().height) : 56;
  const bottom = nav ? Math.round(nav.getBoundingClientRect().height) : 64;
  document.documentElement.style.setProperty('--m-top', Math.max(0, top) + 'px');
  document.documentElement.style.setProperty('--m-bottom', Math.max(0, bottom) + 'px');
}

export function MobilePrefsProvider({ tenantSlug, children }: { tenantSlug: string; children: React.ReactNode }) {
  const [prefs, setPrefsState] = useState<MobilePrefs>({ ...DEFAULT_PREFS });
  const [hydrated, setHydrated] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncTimer = useRef<number | null>(null);
  const didServerLoad = useRef(false);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const persist = useCallback((next: MobilePrefs) => {
    writePrefs(tenantSlug, next);
    prefsRef.current = next;
    applyScheme(next);
  }, [tenantSlug]);

  const setPrefs = useCallback((next: MobilePrefs | ((current: MobilePrefs) => MobilePrefs)) => {
    setPrefsState((current) => {
      const resolved = normalizePrefs(typeof next === 'function' ? next(current) : next);
      persist(resolved);
      return resolved;
    });
  }, [persist]);

  const updatePrefs = useCallback((patch: Partial<MobilePrefs>) => {
    setPrefs((current) => ({ ...current, ...patch }));
  }, [setPrefs]);

  const toggleTheme = useCallback(() => {
    setPrefs((current) => {
      const order: MobilePrefs['theme'][] = ['light', 'dark', 'system'];
      const index = order.indexOf(current.theme);
      return { ...current, theme: order[(index + 1) % order.length] };
    });
  }, [setPrefs]);

  const toggleView = useCallback(() => {
    setPrefs((current) => ({ ...current, viewMode: current.viewMode === 'short' ? 'list' : 'short' }));
  }, [setPrefs]);

  const toggleLanguage = useCallback(() => {
    setPrefs((current) => ({ ...current, language: current.language === 'te' ? 'en' : 'te' }));
  }, [setPrefs]);

  const refreshUser = useCallback(async () => {
    const next = await currentUser();
    setUser(next);
    return next;
  }, []);

  // Initial local hydrate + tab sync.
  useEffect(() => {
    try { window.localStorage.setItem(ACTIVE_SLUG_KEY, tenantSlug); } catch { /* ignore */ }
    const local = readPrefs(tenantSlug);
    prefsRef.current = local;
    setPrefsState(local);
    applyScheme(local);
    setHydrated(true);
    const media = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const onSchemeChange = () => applyScheme(prefsRef.current);
    media?.addEventListener?.('change', onSchemeChange);
    const onStorage = (event: StorageEvent) => {
      if (event.key && event.key !== prefsKey(tenantSlug)) return;
      const next = readPrefs(tenantSlug);
      prefsRef.current = next;
      setPrefsState(next);
      applyScheme(next);
    };
    window.addEventListener('storage', onStorage);
    return () => {
      media?.removeEventListener?.('change', onSchemeChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [tenantSlug]);

  // Track mobile header / bottom nav heights so the feed can size itself to the
  // remaining viewport without relying on hard-coded pixel values.
  useEffect(() => {
    measureShell();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measureShell()) : null;
    const header = document.querySelector<HTMLElement>('[data-mobile-header]');
    const nav = document.querySelector<HTMLElement>('[data-mobile-nav]');
    if (header) observer?.observe(header);
    if (nav) observer?.observe(nav);
    window.addEventListener('resize', measureShell);
    window.addEventListener('orientationchange', measureShell);
    const raf = window.requestAnimationFrame(measureShell);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measureShell);
      window.removeEventListener('orientationchange', measureShell);
      window.cancelAnimationFrame(raf);
    };
  }, [tenantSlug, hydrated]);

  // Load reader preferences once when signed in.
  useEffect(() => {
    if (!hydrated || didServerLoad.current) return;
    if (!hasSessionHint()) return;
    didServerLoad.current = true;
    let cancelled = false;
    (async () => {
      const nextUser = await currentUser().catch(() => null);
      if (cancelled) return;
      setUser(nextUser);
      if (!nextUser) return;
      setSyncing(true);
      try {
        const response = await api<{ preferences?: Record<string, unknown> }>('/reader/preferences');
        if (cancelled) return;
        const remote = response.preferences?.mobile;
        if (remote && typeof remote === 'object') {
          const merged = normalizePrefs({ ...prefsRef.current, ...remote });
          prefsRef.current = merged;
          setPrefsState(merged);
          persist(merged);
        } else {
          const local = prefsRef.current;
          await api('/reader/preferences', {
            method: 'PATCH',
            body: JSON.stringify(serverPayload(local)),
          }).catch(() => undefined);
        }
        setSyncError(null);
      } catch (error) {
        setSyncError(error instanceof Error ? error.message : 'sync failed');
      } finally {
        if (!cancelled) setSyncing(false);
      }
    })();
    return () => { cancelled = true; };
  }, [hydrated, persist, tenantSlug]);

  // Debounced PATCH on preference changes after hydration.
  useEffect(() => {
    if (!hydrated || !user) return;
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      if (!hasSessionHint() || !prefsRef.current) return;
      setSyncing(true);
      api('/reader/preferences', { method: 'PATCH', body: JSON.stringify(serverPayload(prefsRef.current)) })
        .then(() => setSyncError(null))
        .catch((error: unknown) => setSyncError(error instanceof Error ? error.message : 'sync failed'))
        .finally(() => setSyncing(false));
    }, 700);
    return () => { if (syncTimer.current) window.clearTimeout(syncTimer.current); };
  }, [prefs, hydrated, user]);

  const value = useMemo<MobilePrefsContextValue>(() => ({
    slug: tenantSlug, prefs, hydrated, user, setPrefs, updatePrefs, toggleTheme, toggleView, toggleLanguage,
    refreshUser, syncing, syncError,
  }), [tenantSlug, prefs, hydrated, user, setPrefs, updatePrefs, toggleTheme, toggleView, toggleLanguage, refreshUser, syncing, syncError]);

  return <MobilePrefsContext.Provider value={value}>{children}</MobilePrefsContext.Provider>;
}

function serverPayload(prefs: MobilePrefs): Record<string, unknown> {
  return {
    language: prefs.language,
    districts: prefs.district ? [prefs.district] : [],
    categories: prefs.categories,
    breakingAlerts: prefs.breakingAlerts,
    dailyDigest: prefs.dailyDigest,
    epaperAlerts: prefs.epaperAlerts,
    mobile: prefs,
  };
}

export function useMobilePrefs(): MobilePrefsContextValue {
  const value = useContext(MobilePrefsContext);
  if (!value) throw new Error('useMobilePrefs must be used inside MobilePrefsProvider');
  return value;
}
