'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bell, BellOff, Bookmark, Check, Download, LogOut, Moon, Share2, ShieldCheck, Smartphone, Sun, Trash2, WifiOff } from 'lucide-react';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';
import { usePwa } from '@/components/pwa-register';
import { login, logout, register } from '@/lib/client-api';
import { readBookmarks, writeBookmarks } from '@/lib/mobile-prefs';
import { postLoginPath } from '@/lib/auth-redirect';
import type { AuthUser, District, TenantPublicConfig } from '@/lib/types';

type Tab = 'feed' | 'account' | 'install';
const THEMES: Array<{ key: 'light' | 'dark' | 'system'; te: string; en: string }> = [
  { key: 'light', te: 'లైట్', en: 'Light' }, { key: 'dark', te: 'డార్క్', en: 'Dark' }, { key: 'system', te: 'సిస్టమ్', en: 'System' },
];
const VIEWS: Array<{ key: 'short' | 'list'; te: string; en: string }> = [
  { key: 'short', te: 'స్వైప్', en: 'Swipe' }, { key: 'list', te: 'జాబితా', en: 'List' },
];

export function ProfileCenter({ config }: { config: TenantPublicConfig }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get('next');
  const { slug, prefs, hydrated, user, updatePrefs, refreshUser, syncing, syncError } = useMobilePrefs();
  const pwa = usePwa();
  const [tab, setTab] = useState<Tab>('feed');
  const [localCount, setLocalCount] = useState(0);

  // Auth form state: login or reader registration.
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [notice, setNotice] = useState('');

  const en = prefs.language === 'en';
  const pushOn = pwa.pushState === 'subscribed' || pwa.pushState === 'granted';
  const pushSupported = pwa.pushState !== 'unsupported';

  useEffect(() => { setLocalCount(readBookmarks(slug).length); }, [slug]);

  useEffect(() => {
    if (!pushOn || prefs.breakingAlerts) return;
    updatePrefs({ breakingAlerts: true });
  }, [pushOn, prefs.breakingAlerts, updatePrefs]);

  const t = (te: string, english: string) => (en ? english : te);
  const states = Array.from(new Set(config.districts.map((d) => d.state).filter(Boolean)));
  const districts: District[] = prefs.state ? config.districts.filter((d) => d.state === prefs.state) : config.districts;

  async function submitAuth(event: React.FormEvent) {
    event.preventDefault();
    setAuthBusy(true); setAuthError('');
    try {
      const result = authMode === 'login' ? await login({ email, password }) : await register({ name, email, password });
      const nextUser = result.user as AuthUser;
      await refreshUser();
      setPassword('');
      if (nextUser.role === 'reader' && next && next.startsWith('/')) router.push(next);
      else if (nextUser.role !== 'reader') router.push(postLoginPath(nextUser.role, ''));
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : t('విఫలమైంది', 'Something went wrong'));
    } finally { setAuthBusy(false); }
  }

  async function signOut() {
    await logout().catch(() => undefined);
    await refreshUser();
    pwa.refreshUser().catch(() => undefined);
    setNotice(t('నిష్క్రమించారు', 'Signed out'));
  }

  async function pushAction() {
    if (pwa.pushState === 'subscribed' || pwa.pushState === 'granted') {
      const ok = await pwa.disablePush();
      if (ok) setNotice(t('బ్రేకింగ్ అలర్ట్స్ ఆఫ్ చేయబడ్డాయి', 'Breaking alerts turned off'));
    } else {
      const ok = await pwa.enablePush(prefs.breakingAlerts ? ['breaking', 'news'] : ['news']);
      if (ok) { updatePrefs({ breakingAlerts: true }); setNotice(t('బ్రేకింగ్ అలర్ట్స్ ఆన్ చేయబడ్డాయి', 'Breaking alerts turned on')); }
      else setNotice(t('నోటిఫికేషన్ అనుమతి అవసరం', 'Notification permission is needed'));
    }
  }

  async function installAction() {
    const accepted = await pwa.promptInstall();
    if (accepted) setNotice(t('యాప్ ఇన్‌స్టాల్ అయింది', 'App installed'));
  }

  async function clearLocalBookmarks() {
    writeBookmarks(slug, []);
    setLocalCount(0);
    setNotice(t('లోకల్ బుక్‌మార్క్‌లు తొలగించబడ్డాయి', 'Local bookmarks cleared'));
  }

  return (
    <div className="m-page" data-mobile-profile>
      <header>
        <h1 className="m-page-title">{t('ప్రొఫైల్ & సెట్టింగ్స్', 'Profile & settings')}</h1>
        <p className="m-page-sub">{t('మీ ఫీడ్, అలర్ట్స్, థీమ్, యాప్ — అన్నీ ఒకే చోట.', 'Tune your feed, alerts, theme and app in one place.')}</p>
      </header>

      <div className="m-segmented mt-4" role="tablist" aria-label={t('ప్రొఫైల్ విభాగాలు', 'Profile sections')}>
        <button type="button" role="tab" aria-selected={tab === 'feed'} className={tab === 'feed' ? 'is-active' : ''} onClick={() => setTab('feed')}>{t('ఫీడ్', 'Feed')}</button>
        <button type="button" role="tab" aria-selected={tab === 'account'} className={tab === 'account' ? 'is-active' : ''} onClick={() => setTab('account')}>{t('ఖాతా', 'Account')}</button>
        <button type="button" role="tab" aria-selected={tab === 'install'} className={tab === 'install' ? 'is-active' : ''} onClick={() => setTab('install')}>{t('యాప్', 'App')}</button>
      </div>
      {notice ? <p className="mt-3 rounded-xl bg-[var(--m-surface-soft)] px-3 py-2 text-xs font-bold" role="status">{notice}</p> : null}

      {tab === 'feed' ? (
        <>
          <section className="m-section">
            <h2 className="m-section-title">{t('భాష & థీమ్', 'Language & theme')}</h2>
            <div className="m-chip-row" role="group" aria-label={t('భాష', 'Language')}>
              <button type="button" className={'m-chip-btn' + (prefs.language === 'te' ? ' is-active' : '')} onClick={() => updatePrefs({ language: 'te' })}>తెలుగు</button>
              <button type="button" className={'m-chip-btn' + (prefs.language === 'en' ? ' is-active' : '')} onClick={() => updatePrefs({ language: 'en' })}>English</button>
            </div>
            <div className="m-segmented mt-3" role="group" aria-label={t('థీమ్', 'Theme')}>
              {THEMES.map((item) => (
                <button key={item.key} type="button" className={prefs.theme === item.key ? 'is-active' : ''} aria-pressed={prefs.theme === item.key} onClick={() => updatePrefs({ theme: item.key })}>
                  {item.key === 'dark' ? <Moon size={13} className="mr-1 inline" /> : item.key === 'light' ? <Sun size={13} className="mr-1 inline" /> : null}{t(item.te, item.en)}
                </button>
              ))}
            </div>
            <div className="m-segmented mt-3" role="group" aria-label={t('వీక్షణ విధానం', 'View mode')}>
              {VIEWS.map((item) => (
                <button key={item.key} type="button" className={prefs.viewMode === item.key ? 'is-active' : ''} aria-pressed={prefs.viewMode === item.key} onClick={() => updatePrefs({ viewMode: item.key })}>{t(item.te, item.en)}</button>
              ))}
            </div>
          </section>

          <section className="m-section">
            <h2 className="m-section-title">{t('ప్రాంతం', 'Your location')}</h2>
            <div className="m-field">
              <span className="m-label">{t('రాష్ట్రం', 'State')}</span>
              <div className="m-chip-row">
                <button type="button" className={'m-chip-btn' + (!prefs.state ? ' is-active' : '')} onClick={() => updatePrefs({ state: '', district: '' })}>{t('అన్నీ', 'All')}</button>
                {states.map((state) => <button key={state} type="button" className={'m-chip-btn' + (prefs.state === state ? ' is-active' : '')} onClick={() => updatePrefs({ state, district: '' })}>{state}</button>)}
              </div>
            </div>
            <div className="m-field mt-3">
              <span className="m-label">{t('జిల్లా', 'District')}</span>
              <div className="m-chip-row">
                <button type="button" className={'m-chip-btn' + (!prefs.district ? ' is-active' : '')} onClick={() => updatePrefs({ district: '' })}>{t('అన్నీ', 'All')}</button>
                {districts.map((district) => <button key={district.id} type="button" className={'m-chip-btn' + (prefs.district === district.slug ? ' is-active' : '')} onClick={() => updatePrefs({ district: district.slug })}>{district.name}</button>)}
              </div>
            </div>
            <label className="m-field mt-3">
              <span className="m-label">{t('మీ ఏరియా / కాలనీ (ఐచ్ఛికం)', 'Your area / locality (optional)')}</span>
              <input className="m-input" value={prefs.area} maxLength={80} placeholder={t('ఉదా: కుకట్‌పల్లి', 'e.g. Kukatpally')} onChange={(event) => updatePrefs({ area: event.target.value })} />
            </label>
          </section>

          <section className="m-section">
            <h2 className="m-section-title">{t('మీ ఆసక్తుల విభాగాలు', 'Interested sections')}</h2>
            <div className="m-chip-row">
              {config.categories.map((category) => {
                const active = prefs.categories.includes(category.slug);
                return (
                  <button key={category.id} type="button" className={'m-chip-btn' + (active ? ' is-active' : '')} aria-pressed={active}
                    onClick={() => updatePrefs({ categories: active ? prefs.categories.filter((c) => c !== category.slug) : [...prefs.categories, category.slug].slice(0, 20) })}>
                    {t(category.nameTe, category.nameEn)}
                  </button>
                );
              })}
            </div>
            {prefs.categories.length ? <button type="button" className="mt-3 text-xs font-bold text-brand" onClick={() => updatePrefs({ categories: [] })}>{t('అన్నీ తొలగించు', 'Clear all')}</button> : null}
          </section>

          <section className="m-section">
            <h2 className="m-section-title">{t('అలర్ట్స్', 'Alerts')}</h2>
            <div className="m-switch-row">
              <div><p className="text-sm font-bold">{t('బ్రేకింగ్ న్యూస్ అలర్ట్స్', 'Breaking news alerts')}</p><p className="text-xs text-muted">{t('ముఖ్య వార్తలు వచ్చిన వెంటనే తెలియజేస్తాం.', 'Get notified the moment big news breaks.')}</p></div>
              <button type="button" role="switch" aria-checked={pushOn} aria-label={t('బ్రేకింగ్ న్యూస్ అలర్ట్స్', 'Breaking news alerts')} className="m-switch" onClick={() => void pushAction()} />
            </div>
            <div className="m-switch-row">
              <div><p className="text-sm font-bold">{t('రోజువారీ డైజెస్ట్', 'Daily digest')}</p><p className="text-xs text-muted">{t('ఉదయం ముఖ్యాంశాల సారాంశం.', 'Morning round-up of the top stories.')}</p></div>
              <button type="button" role="switch" aria-checked={prefs.dailyDigest} aria-label={t('రోజువారీ డైజెస్ట్', 'Daily digest')} className="m-switch" onClick={() => updatePrefs({ dailyDigest: !prefs.dailyDigest })} />
            </div>
            <div className="m-switch-row">
              <div><p className="text-sm font-bold">{t('ఈ-పేపర్ అలర్ట్స్', 'E-paper alerts')}</p><p className="text-xs text-muted">{t('నేటి ఈడిషన్ విడుదలైనప్పుడు.', 'When today’s edition is out.')}</p></div>
              <button type="button" role="switch" aria-checked={prefs.epaperAlerts} aria-label={t('ఈ-పేపర్ అలర్ట్స్', 'E-paper alerts')} className="m-switch" onClick={() => updatePrefs({ epaperAlerts: !prefs.epaperAlerts })} />
            </div>
            {!pushSupported ? <p className="mt-2 flex items-center gap-1 text-xs text-muted"><BellOff size={13} /> {t('ఈ బ్రౌజర్‌లో పుష్ నోటిఫికేషన్లు అందుబాటులో లేవు.', 'Push notifications are not available in this browser.')}</p> : null}
            {pwa.pushState === 'denied' ? <p className="mt-2 text-xs text-muted">{t('నోటిఫికేషన్లు బ్లాక్ చేయబడ్డాయి. బ్రౌజర్ సెట్టింగ్స్‌లో అనుమతించండి.', 'Notifications are blocked. Allow them in browser settings.')}</p> : null}
            {!user ? <p className="mt-2 text-xs text-muted">{t('అలర్ట్స్ సింక్ కోసం లాగిన్ చేయండి.', 'Sign in to sync alerts across devices.')}</p> : null}
          </section>

          <div className="mt-4 flex items-center gap-2 text-xs text-muted" data-sync-status>
            {hydrated && user ? (syncing ? t('సింక్ అవుతోంది…', 'Syncing…') : syncError ? t('సింక్ విఫలమైంది — మళ్లీ ప్రయత్నిస్తాం', 'Sync failed — we will retry') : <><Check size={13} /> {t('మీ ఖాతాలో సేవ్ అయింది', 'Saved to your account')}</>) : (hydrated ? t('ఈ పరికరంలో సేవ్ అయింది', 'Saved on this device') : '')}
          </div>
        </>
      ) : null}

      {tab === 'account' ? (
        <>
          {user ? (
            <>
              <section className="m-section" data-mobile-account>
                <div className="flex items-center gap-3">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-base font-black text-white" style={{ background: 'var(--brand)' }}>{user.name.trim().slice(0, 1).toUpperCase()}</span>
                  <div className="min-w-0"><p className="truncate text-base font-black">{user.name}</p><p className="truncate text-xs text-muted">{user.email}</p></div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href="/account" className="m-btn m-btn-secondary"><Bookmark size={15} /> {t('పుస్తక గుర్తులు & చరిత్ర', 'Bookmarks & history')}</Link>
                  {user.role === 'reader' ? <Link href="/subscribe" className="m-btn m-btn-secondary"><ShieldCheck size={15} /> {t('ప్రీమియం', 'Premium')}</Link> : <Link href="/admin" className="m-btn m-btn-secondary">{t('న్యూస్‌రూమ్', 'Newsroom')}</Link>}
                  <button type="button" className="m-btn m-btn-secondary" onClick={() => void signOut()}><LogOut size={15} /> {t('నిష్క్రమించండి', 'Sign out')}</button>
                </div>
              </section>
              <section className="m-section">
                <h2 className="m-section-title"><Bookmark size={16} /> {t('ఈ పరికరంలో సేవ్ చేసినవి', 'Saved on this device')}</h2>
                <p className="text-sm text-muted">{t(localCount + ' వార్తలు ఆఫ్‌లైన్‌లో చదవడానికి సిద్ధంగా ఉన్నాయి.', localCount + ' stories ready to read offline.')}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href="/bookmarks" className="m-btn">{t('బుక్‌మార్క్‌లు చూడండి', 'View bookmarks')}</Link>
                  {localCount > 0 ? <button type="button" className="m-btn m-btn-secondary" onClick={clearLocalBookmarks}><Trash2 size={15} /> {t('తొలగించు', 'Clear')}</button> : null}
                </div>
              </section>
            </>
          ) : (
            <>
              <section className="m-section">
                <h2 className="m-section-title">{t('సైన్ ఇన్', 'Sign in')}</h2>
                <p className="text-sm text-muted">{t('మీ బుక్‌మార్క్‌లు, చరిత్ర, ఫీడ్ సెట్టింగ్స్ అన్ని పరికరాల్లో సింక్ అవుతాయి.', 'Sync bookmarks, history and feed settings across devices.')}</p>
                <div className="m-segmented mt-3" role="tablist" aria-label={t('ఖాతా రకం', 'Account mode')}>
                  <button type="button" role="tab" aria-selected={authMode === 'login'} className={authMode === 'login' ? 'is-active' : ''} onClick={() => setAuthMode('login')}>{t('లాగిన్', 'Sign in')}</button>
                  <button type="button" role="tab" aria-selected={authMode === 'register'} className={authMode === 'register' ? 'is-active' : ''} onClick={() => setAuthMode('register')}>{t('కొత్త ఖాతా', 'Create account')}</button>
                  <span aria-hidden="true" />
                </div>
                <form className="mt-3 space-y-3" onSubmit={submitAuth}>
                  {authMode === 'register' ? (
                    <label className="m-field"><span className="m-label">{t('పేరు', 'Name')}</span><input className="m-input" required minLength={2} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></label>
                  ) : null}
                  <label className="m-field"><span className="m-label">{t('ఇమెయిల్', 'Email')}</span><input className="m-input" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
                  <label className="m-field"><span className="m-label">{t('పాస్‌వర్డ్', 'Password')}</span><input className="m-input" type="password" required minLength={8} autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
                  {authError ? <p role="alert" className="text-sm font-semibold text-red-600">{authError}</p> : null}
                  <button type="submit" className="m-btn w-full" disabled={authBusy}>{authBusy ? t('జరుగుతోంది…', 'Please wait…') : authMode === 'login' ? t('సైన్ ఇన్', 'Sign in') : t('ఖాతా సృష్టించండి', 'Create account')}</button>
                </form>
              </section>
              <section className="m-section">
                <h2 className="m-section-title"><Bookmark size={16} /> {t('ఈ పరికరంలో సేవ్ చేసినవి', 'Saved on this device')}</h2>
                <p className="text-sm text-muted">{t(localCount + ' వార్తలు ఈ పరికరంలో ఉన్నాయి. లాగిన్ చేస్తే మరో ఫోన్‌లోనూ కనిపిస్తాయి.', localCount + ' stories saved on this device. Sign in to see them on your other phone.')}</p>
                <Link href="/bookmarks" className="m-btn m-btn-secondary mt-3">{t('బుక్‌మార్క్‌లు చూడండి', 'View bookmarks')}</Link>
              </section>
            </>
          )}
        </>
      ) : null}

      {tab === 'install' ? (
        <>
          <section className="m-section">
            <h2 className="m-section-title"><Smartphone size={16} /> {t('యాప్‌గా ఇన్‌స్టాల్ చేసుకోండి', 'Install as an app')}</h2>
            <p className="text-sm leading-6 text-muted">{t('హోమ్ స్క్రీన్ నుంచి ఒక్క నొక్కుడులో తెరవండి, ఆఫ్‌లైన్‌లో చదవండి, బ్రేకింగ్ అలర్ట్స్ పొందండి.', 'Open in one tap from your home screen, read offline and get breaking alerts.')}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {pwa.standalone ? <span className="m-badge-pill"><Check size={13} /> {t('యాప్‌లో తెరిచి ఉంది', 'Running as an app')}</span> : (
                <button type="button" className="m-btn" onClick={() => void installAction()} data-install-button>
                  <Download size={16} /> {pwa.canInstall ? t('ఇన్‌స్టాల్', 'Install') : t('ఎలా ఇన్‌స్టాల్ చేయాలి?', 'How to install')}
                </button>
              )}
              {!pwa.standalone && pwa.canInstall && !pwa.isIos ? <button type="button" className="m-btn m-btn-secondary" onClick={pwa.openInstallGuide}>{t('సూచనలు', 'Steps')}</button> : null}
            </div>
            <ul className="mt-3 space-y-1.5 text-xs leading-5 text-muted">
              <li>• {t('Android (Chrome): మెనూ ⋮ → “Install app” లేదా “Add to Home screen”.', 'Android (Chrome): menu ⋮ → “Install app” or “Add to Home screen”.')}</li>
              <li>• {t('iPhone (Safari): Share → “Add to Home Screen”.', 'iPhone (Safari): Share → “Add to Home Screen”.')}</li>
              <li>• {t('డెస్క్‌టాప్: చిరునామా బార్‌లోని ఇన్‌స్టాల్ చిహ్నం నొక్కండి.', 'Desktop: click the install icon in the address bar.')}</li>
            </ul>
          </section>
          <section className="m-section">
            <h2 className="m-section-title"><WifiOff size={16} /> {t('ఆఫ్‌లైన్ & పంచుకోవడం', 'Offline & sharing')}</h2>
            <div className="m-link-row"><span>{t('ఇంటర్నెట్ స్థితి', 'Connection')}</span><span className="m-badge-pill">{pwa.online === 'online' ? t('ఆన్‌లైన్', 'Online') : t('ఆఫ్‌లైన్', 'Offline')}</span></div>
            <div className="m-link-row"><span>{t('వెర్షన్ నవీకరణ', 'App update')}</span>{pwa.updateReady ? <button type="button" className="text-brand" onClick={pwa.applyUpdate}>{t('రిఫ్రెష్ చేయండి', 'Refresh now')}</button> : <span className="m-badge-pill">{t('తాజాగా ఉంది', 'Up to date')}</span>}</div>
            <button type="button" className="m-btn m-btn-secondary mt-3" onClick={async () => {
              const shareData = { title: config.tenant.settings.siteNameTe ?? config.tenant.name, url: window.location.origin + '/' };
              try { if (navigator.share) await navigator.share(shareData); else if (navigator.clipboard) { await navigator.clipboard.writeText(shareData.url); setNotice(t('లింక్ కాపీ అయింది', 'Link copied')); } } catch { /* cancelled */ }
            }}><Share2 size={15} /> {t('ఈ యాప్‌ను పంచుకోండి', 'Share this app')}</button>
          </section>
          <section className="m-section">
            <h2 className="m-section-title"><Bell size={16} /> {t('నోటిఫికేషన్లు', 'Notifications')}</h2>
            <div className="m-link-row"><span>{t('పుష్ స్థితి', 'Push status')}</span><span className="m-badge-pill">{pushOn ? t('ఆన్', 'On') : pwa.pushState === 'denied' ? t('బ్లాక్', 'Blocked') : pwa.pushState === 'unsupported' ? t('అందుబాటులో లేదు', 'Unavailable') : t('ఆఫ్', 'Off')}</span></div>
            {pushSupported ? <button type="button" className="m-btn m-btn-secondary mt-3" disabled={pwa.pushBusy} onClick={() => void pushAction()}>{pushOn ? <BellOff size={15} /> : <Bell size={15} />}{pushOn ? t('అలర్ట్స్ ఆఫ్ చేయండి', 'Turn alerts off') : t('బ్రేకింగ్ అలర్ట్స్ ఆన్ చేయండి', 'Turn breaking alerts on')}</button> : null}
          </section>
        </>
      ) : null}
    </div>
  );
}
