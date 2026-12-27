'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, apiBase, currentUser } from '@/lib/client-api';
import { INSTALL_DISMISS_KEY } from '@/lib/mobile-prefs';
import type { AuthUser } from '@/lib/types';

type PushState = 'unsupported' | 'default' | 'granted' | 'denied' | 'subscribed' | 'working';
type NetworkState = 'online' | 'offline';
interface BeforeInstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>; }

interface PwaContextValue {
  tenantSlug: string;
  online: NetworkState;
  updateReady: boolean;
  applyUpdate: () => void;
  canInstall: boolean;
  standalone: boolean;
  isIos: boolean;
  installDismissed: boolean;
  promptInstall: () => Promise<boolean>;
  dismissInstall: () => void;
  installGuideOpen: boolean;
  openInstallGuide: () => void;
  closeInstallGuide: () => void;
  pushState: PushState;
  pushBusy: boolean;
  enablePush: (topics?: string[]) => Promise<boolean>;
  disablePush: () => Promise<boolean>;
  dismissUpdate: () => void;
  user: AuthUser | null;
  refreshUser: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue | null>(null);

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const normalized = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(normalized);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const matchMediaStandalone = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return matchMediaStandalone || iosStandalone;
}

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

export function PwaProvider({ tenantSlug, children }: { tenantSlug: string; children: React.ReactNode }) {
  const [online, setOnline] = useState<NetworkState>('online');
  const [updateReady, setUpdateReady] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [installDismissed, setInstallDismissed] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [pushState, setPushState] = useState<PushState>('default');
  const [pushBusy, setPushBusy] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const reloadingRef = useRef(false);
  const hadControllerRef = useRef(false);

  const refreshUser = useCallback(async () => { setUser(await currentUser()); }, []);

  useEffect(() => {
    setOnline(navigator.onLine ? 'online' : 'offline');
    const onOnline = () => setOnline('online');
    const onOffline = () => setOnline('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); };
  }, []);

  useEffect(() => {
    setStandalone(isStandaloneMode());
    setIsIos(isIosSafari());
    try { setInstallDismissed(window.localStorage.getItem(INSTALL_DISMISS_KEY) === '1'); } catch { /* ignore */ }
    const media = typeof window.matchMedia === 'function' ? window.matchMedia('(display-mode: standalone)') : null;
    const onDisplayMode = () => setStandalone(isStandaloneMode());
    media?.addEventListener?.('change', onDisplayMode);
    return () => media?.removeEventListener?.('change', onDisplayMode);
  }, []);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => { event.preventDefault(); setInstallEvent(event as BeforeInstallPromptEvent); };
    const onInstalled = () => { setInstallEvent(null); setStandalone(true); };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onBeforeInstall); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  useEffect(() => {
    void refreshUser();
    setPushState(currentPushState());
  }, [refreshUser]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) {
      setPushState((state) => (state === 'working' ? 'unsupported' : state));
      return;
    }
    if (navigator.serviceWorker.controller) hadControllerRef.current = true;
    let registration: ServiceWorkerRegistration | null = null;
    let cancelled = false;

    const promote = (worker: ServiceWorker | null) => {
      if (!worker) return;
      if (navigator.serviceWorker.controller) { setWaitingWorker(worker); setUpdateReady(true); }
      else void worker.postMessage({ type: 'SKIP_WAITING' });
    };
    const trackInstalling = (worker: ServiceWorker | null) => {
      if (!worker) return;
      worker.addEventListener('statechange', () => { if (worker.state === 'installed') promote(worker); });
    };

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadControllerRef.current) { hadControllerRef.current = true; return; }
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    });

    const register = async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js?tenant=' + encodeURIComponent(tenantSlug), { scope: '/' });
        if (cancelled) return;
        registration = reg;
        if (reg.waiting) promote(reg.waiting);
        reg.addEventListener('updatefound', () => trackInstalling(reg.installing));
        setPushState(currentPushState());
      } catch { /* registration can fail on insecure origins or blocked storage */ }
    };
    if (document.readyState === 'complete') void register();
    else window.addEventListener('load', () => void register(), { once: true });

    const onVisible = () => { if (document.visibilityState === 'visible' && registration) void registration.update().catch(() => undefined); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; document.removeEventListener('visibilitychange', onVisible); };
  }, [tenantSlug]);

  const applyUpdate = useCallback(() => {
    if (waitingWorker) { waitingWorker.postMessage({ type: 'SKIP_WAITING' }); return; }
    window.location.reload();
  }, [waitingWorker]);
  const dismissUpdate = useCallback(() => setUpdateReady(false), []);

  const promptInstall = useCallback(async (): Promise<boolean> => {
    if (installEvent) {
      try {
        await installEvent.prompt();
        const choice = await installEvent.userChoice;
        setInstallEvent(null);
        return choice.outcome === 'accepted';
      } catch { setInstallEvent(null); return false; }
    }
    if (isIosSafari() && !isStandaloneMode()) { setInstallGuideOpen(true); return false; }
    return false;
  }, [installEvent]);

  const dismissInstall = useCallback(() => {
    setInstallDismissed(true);
    try { window.localStorage.setItem(INSTALL_DISMISS_KEY, '1'); } catch { /* ignore */ }
  }, []);
  const openInstallGuide = useCallback(() => setInstallGuideOpen(true), []);
  const closeInstallGuide = useCallback(() => setInstallGuideOpen(false), []);

  const enablePush = useCallback(async (topics: string[] = ['breaking', 'news']): Promise<boolean> => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) { setPushState('unsupported'); return false; }
    setPushBusy(true);
    setPushState('working');
    try {
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (permission !== 'granted') { setPushState(permission === 'denied' ? 'denied' : 'default'); return false; }
      const registration = await navigator.serviceWorker.ready;
      const keyResponse = await fetch(apiBase() + '/public/push/vapid-key', { credentials: 'include', cache: 'no-store' });
      if (!keyResponse.ok) throw new Error('Push is not available');
      const { publicKey } = await keyResponse.json() as { publicKey: string };
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource });
      }
      const payload = subscription.toJSON() as { endpoint?: string; keys?: { p256dh: string; auth: string } };
      await api('/public/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription: { endpoint: payload.endpoint, keys: payload.keys }, topics }) });
      setPushState('subscribed');
      return true;
    } catch {
      setPushState(Notification.permission === 'denied' ? 'denied' : (await currentPushStateAsync()));
      return false;
    } finally { setPushBusy(false); }
  }, []);

  const disablePush = useCallback(async (): Promise<boolean> => {
    setPushBusy(true);
    try {
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          const endpoint = subscription.endpoint;
          await api('/public/push/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint }) }).catch(() => undefined);
          await subscription.unsubscribe().catch(() => undefined);
        }
      }
      setPushState(Notification.permission === 'denied' ? 'denied' : 'default');
      return true;
    } finally { setPushBusy(false); }
  }, []);

  const canInstall = Boolean(installEvent) || (isIos && !standalone);

  const value = useMemo<PwaContextValue>(() => ({
    tenantSlug, online, updateReady, applyUpdate, canInstall, standalone, isIos, installDismissed,
    promptInstall, dismissInstall, installGuideOpen, openInstallGuide, closeInstallGuide,
    pushState, pushBusy, enablePush, disablePush, dismissUpdate, user, refreshUser,
  }), [tenantSlug, online, updateReady, applyUpdate, canInstall, standalone, isIos, installDismissed, promptInstall, dismissInstall, installGuideOpen, openInstallGuide, closeInstallGuide, pushState, pushBusy, enablePush, disablePush, dismissUpdate, user, refreshUser]);

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

async function currentPushStateAsync(): Promise<PushState> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) return Notification.permission === 'granted' ? 'subscribed' : 'default';
    return Notification.permission === 'granted' ? 'granted' : 'default';
  } catch { return Notification.permission === 'granted' ? 'granted' : 'default'; }
}

function currentPushState(): PushState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' ? 'granted' : 'default';
}

export function usePwa(): PwaContextValue {
  const value = useContext(PwaContext);
  if (!value) throw new Error('usePwa must be used inside PwaProvider');
  return value;
}

export function useOnline(): boolean {
  return usePwa().online === 'online';
}

export { PwaProvider as PwaRegister };
