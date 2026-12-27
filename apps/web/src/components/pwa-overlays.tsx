'use client';
import { WifiOff } from 'lucide-react';
import { usePwa } from '@/components/pwa-register';
import { useMobilePrefs } from '@/components/mobile-prefs-provider';

export function PwaOverlays() {
  const { online, updateReady, applyUpdate, dismissUpdate, canInstall, installDismissed, promptInstall, dismissInstall, installGuideOpen, closeInstallGuide } = usePwa();
  const { prefs } = useMobilePrefs();
  const en = prefs.language === 'en';
  return (
    <>
      {online === 'offline' ? (
        <div className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 bg-neutral-900 px-3 py-1.5 text-center text-xs font-semibold text-white" role="status">
          <WifiOff size={13} /> {en ? 'You are offline. Showing saved stories.' : 'మీరు ఆఫ్‌లైన్‌లో ఉన్నారు. సేవ్ చేసిన వార్తలు చూపుతున్నాం.'}
        </div>
      ) : null}

      {updateReady ? (
        <div className="fixed inset-x-3 bottom-[calc(var(--m-bottom,64px)+12px)] z-[70] mx-auto flex max-w-md items-center gap-3 rounded-xl border border-line bg-white p-3 shadow-xl md:bottom-4" role="status">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-black">{en ? 'A new edition is ready' : 'కొత్త వెర్షన్ అందుబాటులో ఉంది'}</p>
            <p className="text-xs text-muted">{en ? 'Refresh to load the latest news experience.' : 'తాజా అనుభవం కోసం రిఫ్రెష్ చేయండి.'}</p>
          </div>
          <button type="button" onClick={applyUpdate} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-white">{en ? 'Refresh' : 'రిఫ్రెష్'}</button>
          <button type="button" onClick={dismissUpdate} className="px-1 text-lg leading-none text-muted" aria-label={en ? 'Dismiss' : 'మూసివేయండి'}>×</button>
        </div>
      ) : null}

      {canInstall && !installDismissed && !installGuideOpen ? (
        <div className="fixed inset-x-3 bottom-[calc(var(--m-bottom,64px)+12px)] z-[65] mx-auto flex max-w-md items-center gap-3 rounded-xl border border-line bg-white p-3 shadow-xl md:hidden" role="dialog" aria-label={en ? 'Install the app' : 'యాప్ ఇన్‌స్టాల్ చేయండి'}>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-black">{en ? 'Install the news app' : 'వార్తా యాప్‌ను ఇన్‌స్టాల్ చేయండి'}</p>
            <p className="text-xs text-muted">{en ? 'Faster launches, offline reading and breaking alerts.' : 'వేగంగా తెరవండి, ఆఫ్‌లైన్‌లో చదవండి, బ్రేకింగ్ అలర్ట్స్ పొందండి.'}</p>
          </div>
          <button type="button" onClick={() => void promptInstall()} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-white">{en ? 'Install' : 'ఇన్‌స్టాల్'}</button>
          <button type="button" onClick={dismissInstall} className="px-1 text-xs text-muted">{en ? 'Later' : 'తర్వాత'}</button>
        </div>
      ) : null}

      {installGuideOpen ? (
        <div className="fixed inset-0 z-[80] grid place-items-end bg-black/50 p-3 md:place-items-center" role="dialog" aria-modal="true" aria-label={en ? 'Add to Home Screen' : 'హోమ్ స్క్రీన్‌కు జోడించండి'}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-black">{en ? 'Add to Home Screen' : 'హోమ్ స్క్రీన్‌కు జోడించండి'}</h2>
            <ol className="mt-3 space-y-2 text-sm leading-6 text-muted">
              <li>{en ? '1. Tap the Share button in Safari.' : '1. Safariలో కింద ఉన్న Share బటన్ నొక్కండి.'}</li>
              <li>{en ? '2. Choose “Add to Home Screen”.' : '2. “Add to Home Screen” ఎంచుకోండి.'}</li>
              <li>{en ? '3. Tap “Add” — the app opens like a native app.' : '3. “Add” నొక్కండి — యాప్ సొంత యాప్‌లా తెరుచుకుంటుంది.'}</li>
            </ol>
            <button type="button" onClick={closeInstallGuide} className="mt-4 w-full rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white">{en ? 'Got it' : 'అర్థమైంది'}</button>
          </div>
        </div>
      ) : null}
    </>
  );
}
