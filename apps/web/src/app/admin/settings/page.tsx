'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Button, Card, ErrorBox, Input, PageHeader, Select, Spinner, StatusBadge } from '@/components/admin/ui';
import { MediaPicker, type MediaItem } from '@/components/admin/media-picker';
import { useI18n } from '@/components/admin/i18n-provider';
import type { TranslationKey } from '@/lib/i18n';
import { ImagePlus, RefreshCw, Smartphone } from 'lucide-react';

interface PlanInfo { name: string; priceMonthly: number; priceAnnual?: number }
interface Overview {
  tenant: { id: string; slug: string; name: string; primaryDomain: string | null; status: string; planCode: string; trialEndsAt: string | null; storageUsedBytes: number };
  settings: Record<string, unknown>; branding: Record<string, unknown>; hasRazorpaySecret: boolean; plan: PlanInfo | null;
  limits: { staffSeats: number; storageGb: number; customDomains: number; epaperPagesPerMonth: number };
  subscription: { status: string; currentPeriodEnd: string } | null;
}
interface DnsRecord { type: string; name: string; value: string; ttl?: number }
interface DomainRow {
  id: string; domain: string; kind: string; status: string; isPrimary: boolean; sslStatus: string; verificationToken: string;
  failureReason: string | null; url: string; expiresAt: string | null;
  instructions: { type: string; name: string; value: string; note: string; records?: DnsRecord[] };
}

const DEFAULT_PWA_ICON = '/api/public/pwa-icon/192';
const themeOptions: Array<{ value: string; key: TranslationKey }> = [
  { value: 'classic', key: 'settings.general.theme.classic' },
  { value: 'modern', key: 'settings.general.theme.modern' },
  { value: 'midnight', key: 'settings.general.theme.midnight' },
];

export default function SettingsPage() {
  const { t, d, money } = useI18n();
  const [data, setData] = useState<Overview | null>(null); const [domains, setDomains] = useState<DomainRow[]>([]); const [tab, setTab] = useState<'general' | 'branding' | 'domains' | 'billing'>('general');
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [newDomain, setNewDomain] = useState(''); const [asAlias, setAsAlias] = useState(false); const [saving, setSaving] = useState(false);
  const [general, setGeneral] = useState({ siteNameTe: '', siteNameEn: '', taglineTe: '', primaryColor: '#b91c1c', accentColor: '#f59e0b', theme: 'classic', publicLanguage: 'te', contentLanguage: 'te', dashboardLanguage: 'en', analyticsGaId: '', breakingExpiryHours: 6, epaperFreeDays: 3, commentsEnabled: true, senderName: '', senderEmail: '', razorpayKeyId: '', razorpayKeySecret: '' });
  const [branding, setBranding] = useState({ primaryColor: '#b91c1c', accentColor: '#f59e0b', theme: 'classic', customCss: '', pwaShortName: '', pwaIconKey: '' as string | null });
  const [iconPreview, setIconPreview] = useState<MediaItem | null>(null);
  const [iconPicker, setIconPicker] = useState(false);
  const [iconVersion, setIconVersion] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      const [o, dm] = await Promise.all([api<Overview>('/admin/settings'), api<DomainRow[]>('/admin/settings/domains')]);
      setData(o); setDomains(dm);
      const s = o.settings;
      const publicLanguage = String(s.publicLanguage ?? s.language ?? 'te');
      setGeneral({
        siteNameTe: String(s.siteNameTe ?? o.tenant.name), siteNameEn: String(s.siteNameEn ?? ''), taglineTe: String(s.taglineTe ?? ''),
        primaryColor: String(s.primaryColor ?? '#b91c1c'), accentColor: String(s.accentColor ?? '#f59e0b'), theme: String(s.theme ?? 'classic'),
        publicLanguage, contentLanguage: String(s.contentLanguage ?? publicLanguage), dashboardLanguage: String(s.dashboardLanguage ?? 'en'),
        analyticsGaId: String(s.analyticsGaId ?? ''), breakingExpiryHours: Number(s.breakingExpiryHours ?? 6), epaperFreeDays: Number(s.epaperFreeDays ?? 3),
        commentsEnabled: Boolean(s.commentsEnabled ?? true), senderName: String(s.senderName ?? ''), senderEmail: String(s.senderEmail ?? ''),
        razorpayKeyId: String(s.razorpayKeyId ?? ''), razorpayKeySecret: '',
      });
      setBranding({ primaryColor: String(o.branding.primaryColor ?? '#b91c1c'), accentColor: String(o.branding.accentColor ?? '#f59e0b'), theme: String(o.branding.theme ?? 'classic'), customCss: String(o.branding.customCss ?? ''), pwaShortName: String(o.branding.pwaShortName ?? ''), pwaIconKey: typeof o.branding.pwaIconKey === 'string' && o.branding.pwaIconKey ? o.branding.pwaIconKey : null });
    } catch (e) { setError(e instanceof Error ? e.message : t('common.loadFailed')); }
  }, [t]);
  useEffect(() => { load(); }, []);

  function touchBranding(patch: Partial<typeof branding>, refreshIcon = false) {
    setBranding((current) => ({ ...current, ...patch }));
    if (refreshIcon) setIconVersion(Date.now());
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const payload: Record<string, unknown> = {
        ...general,
        language: general.publicLanguage,
        analyticsGaId: general.analyticsGaId || null,
        razorpayKeyId: general.razorpayKeyId || null,
      };
      if (!general.senderEmail.trim()) delete payload.senderEmail;
      if (!general.senderName.trim()) delete payload.senderName;
      if (!general.razorpayKeySecret) delete payload.razorpayKeySecret;
      await api('/admin/settings', { method: 'PATCH', body: JSON.stringify(payload) });
      setNotice(t('settings.general.saved')); await load();
    } catch (err) { setError(err instanceof Error ? err.message : t('common.failed')); } finally { setSaving(false); }
  }
  async function saveBranding(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const pwaShortName = branding.pwaShortName.trim();
      if (pwaShortName && pwaShortName.length < 2) throw new Error(t('settings.branding.shortNameError'));
      const payload = { primaryColor: branding.primaryColor, accentColor: branding.accentColor, theme: branding.theme, customCss: branding.customCss, pwaShortName: pwaShortName || null, pwaIconKey: branding.pwaIconKey || null };
      await api('/admin/settings/branding', { method: 'PATCH', body: JSON.stringify(payload) });
      setNotice(t('settings.branding.saved'));
      setIconVersion(Date.now());
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : t('common.failed')); } finally { setSaving(false); }
  }
  async function addDomain(e: React.FormEvent) {
    e.preventDefault(); setError(''); setNotice('');
    try { setDomains(await api<DomainRow[]>('/admin/settings/domains', { method: 'POST', body: JSON.stringify({ domain: newDomain, alias: asAlias }) })); setNewDomain(''); setAsAlias(false); setNotice(t('settings.domains.verified')); }
    catch (err) { setError(err instanceof Error ? err.message : t('common.failed')); }
  }
  async function verifyDomain(id: string) { try { const result = await api<{ message: string }>('/admin/settings/domains/' + id + '/verify', { method: 'POST' }); setNotice(result.message || t('settings.domains.verified')); setError(''); await load(); } catch (e) { setError(e instanceof Error ? e.message : t('common.failed')); } }
  async function primaryDomain(id: string) { try { await api('/admin/settings/domains/' + id + '/primary', { method: 'POST' }); await load(); } catch (e) { setError(e instanceof Error ? e.message : t('common.failed')); } }
  async function removeDomain(id: string) { if (!window.confirm(t('settings.domains.deleteConfirm'))) return; try { await api('/admin/settings/domains/' + id, { method: 'DELETE' }); await load(); } catch (e) { setError(e instanceof Error ? e.message : t('common.failed')); } }
  if (!data) return <Spinner />;
  const iconSrc = branding.pwaIconKey ? '/api/media/' + branding.pwaIconKey : DEFAULT_PWA_ICON;
  const previewName = branding.pwaShortName.trim() || (general.siteNameTe || data.tenant.name).slice(0, 12);
  const shortNameSaved = String(data.branding.pwaShortName ?? '');
  const statusLabel = (status: string) => { const key = ('status.' + status) as TranslationKey; const value = t(key); return value === key ? status : value; };
  const tabs: Array<{ key: typeof tab; label: string }> = [
    { key: 'general', label: t('settings.tab.general') }, { key: 'branding', label: t('settings.tab.branding') },
    { key: 'domains', label: t('settings.tab.domains') }, { key: 'billing', label: t('settings.tab.billing') },
  ];
  const kindLabel = (kind: string) => kind === 'platform' ? t('settings.domains.platform') : kind === 'alias' ? t('settings.domains.alias') : t('settings.domains.custom');

  return (
    <div>
      <PageHeader title={t('settings.title')} subtitle={data.tenant.name + ' · ' + data.tenant.slug} actions={<a href="/" target="_blank" className="rounded border border-line bg-white px-3 py-2 text-sm font-semibold">{t('settings.viewSite')}</a>} />
      {error ? <ErrorBox message={error} /> : null}{notice ? <div className="mb-4 rounded border border-green-200 bg-green-50 p-3 text-sm text-green-800">{notice}</div> : null}
      <div className="mb-5 flex flex-wrap gap-1 border-b border-line">{tabs.map((item) => <button key={item.key} onClick={() => setTab(item.key)} className={'border-b-2 px-4 py-2 text-sm font-bold ' + (tab === item.key ? 'border-brand text-brand' : 'border-transparent text-muted')}>{item.label}</button>)}</div>
      {tab === 'general' ? (
        <form onSubmit={saveSettings} className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <Card className="space-y-3 p-5">
            <h2 className="font-black">{t('settings.general.publication')}</h2>
            <div className="grid gap-3 sm:grid-cols-2"><Input label={t('settings.general.teluguName')} value={general.siteNameTe} onChange={(e) => setGeneral({ ...general, siteNameTe: e.target.value })} /><Input label={t('settings.general.englishName')} value={general.siteNameEn} onChange={(e) => setGeneral({ ...general, siteNameEn: e.target.value })} /></div>
            <Input label={t('settings.general.taglineTe')} value={general.taglineTe} onChange={(e) => setGeneral({ ...general, taglineTe: e.target.value })} />
            <div className="grid gap-3 sm:grid-cols-2"><Input label={t('settings.general.primaryColor')} type="color" value={general.primaryColor} onChange={(e) => setGeneral({ ...general, primaryColor: e.target.value })} /><Input label={t('settings.general.accentColor')} type="color" value={general.accentColor} onChange={(e) => setGeneral({ ...general, accentColor: e.target.value })} /></div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label={t('settings.general.theme')} value={general.theme} onChange={(e) => setGeneral({ ...general, theme: e.target.value })}>{themeOptions.map((option) => <option key={option.value} value={option.value}>{t(option.key)}</option>)}</Select>
              <Select label={t('settings.general.publicLanguage')} value={general.publicLanguage} onChange={(e) => setGeneral({ ...general, publicLanguage: e.target.value })}><option value="te">{t('settings.general.language.te')}</option><option value="en">{t('settings.general.language.en')}</option></Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label={t('settings.general.contentLanguage')} value={general.contentLanguage} onChange={(e) => setGeneral({ ...general, contentLanguage: e.target.value })}><option value="te">{t('settings.general.language.te')}</option><option value="en">{t('settings.general.language.en')}</option></Select>
              <Select label={t('settings.general.dashboardLanguage')} value={general.dashboardLanguage} onChange={(e) => setGeneral({ ...general, dashboardLanguage: e.target.value })}><option value="en">{t('settings.general.language.en')}</option><option value="te">{t('settings.general.language.te')}</option></Select>
            </div>
            <p className="text-[11px] leading-5 text-muted">{t('settings.general.languageNote')}</p>
            <Button type="submit" disabled={saving}>{t('settings.general.save')}</Button>
          </Card>
          <div className="space-y-4">
            <Card className="space-y-3 p-5">
              <h2 className="font-black">{t('settings.general.content')}</h2>
              <Input type="number" label={t('settings.general.breakingExpiry')} value={general.breakingExpiryHours} onChange={(e) => setGeneral({ ...general, breakingExpiryHours: Number(e.target.value) })} />
              <Input type="number" label={t('settings.general.epaperFreeDays')} value={general.epaperFreeDays} onChange={(e) => setGeneral({ ...general, epaperFreeDays: Number(e.target.value) })} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={general.commentsEnabled} onChange={(e) => setGeneral({ ...general, commentsEnabled: e.target.checked })} /> {t('settings.general.commentsEnabled')}</label>
            </Card>
          </div>
        </form>
      ) : null}
      {tab === 'branding' ? (
        <form onSubmit={saveBranding} className="grid gap-5 xl:grid-cols-[1fr_360px]">
          <div className="space-y-5">
            <Card className="space-y-3 p-5">
              <h2 className="font-black">{t('settings.branding.colors')}</h2>
              <div className="grid gap-3 sm:grid-cols-2"><Input type="color" label={t('settings.general.primaryColor')} value={branding.primaryColor} onChange={(e) => touchBranding({ primaryColor: e.target.value }, true)} /><Input type="color" label={t('settings.general.accentColor')} value={branding.accentColor} onChange={(e) => touchBranding({ accentColor: e.target.value }, true)} /></div>
              <Select label={t('settings.general.theme')} value={branding.theme} onChange={(e) => touchBranding({ theme: e.target.value })}>{themeOptions.map((option) => <option key={option.value} value={option.value}>{t(option.key)}</option>)}</Select>
              <label className="block text-xs font-bold uppercase tracking-wider text-muted">{t('settings.branding.customCss')}</label>
              <textarea value={branding.customCss} onChange={(e) => setBranding({ ...branding, customCss: e.target.value })} rows={8} className="w-full rounded border border-line p-2 font-mono text-xs" placeholder=".site-header { }" />
            </Card>
            <Card className="space-y-3 p-5" data-pwa-branding>
              <div><h2 className="font-black">{t('settings.branding.pwa')}</h2><p className="mt-1 text-xs leading-5 text-muted">{t('settings.branding.pwaHint')}</p></div>
              <div>
                <Input label={t('settings.branding.shortName')} value={branding.pwaShortName} maxLength={24} onChange={(e) => touchBranding({ pwaShortName: e.target.value })} />
                <p className="mt-1 text-[11px] text-muted">({branding.pwaShortName.trim().length}/24){shortNameSaved !== branding.pwaShortName.trim() ? ' · ' + t('common.save') : ''}</p>
              </div>
              <div>
                <p className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">{t('settings.branding.iconPicker')}</p>
                <div className="flex items-start gap-4">
                  <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl border border-line bg-[#faf7f0]">
                    <img src={iconSrc + '?s=256&v=' + iconVersion} alt={t('settings.branding.preview')} className="h-full w-full object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    {iconPreview || branding.pwaIconKey ? (
                      <div className="flex items-center gap-3">
                        {iconPreview ? <img src={iconPreview.variants.w320 ?? iconPreview.url} alt="" className="h-12 w-12 rounded-lg object-cover" /> : null}
                        <div className="min-w-0"><p className="truncate text-xs font-semibold">{iconPreview ? t('settings.branding.preview') : t('settings.branding.saved')}</p><button type="button" onClick={() => { setIconPreview(null); touchBranding({ pwaIconKey: null }, true); }} className="text-xs font-bold text-red-700">{t('common.delete')}</button></div>
                      </div>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => setIconPicker(true)} className="inline-flex items-center gap-1 rounded border border-line px-3 py-1.5 text-xs font-bold hover:border-brand"><ImagePlus size={14} /> {t('settings.branding.iconPicker')}</button>
                      <button type="button" onClick={() => setIconVersion(Date.now())} className="inline-flex items-center gap-1 rounded border border-line px-3 py-1.5 text-xs font-bold hover:border-brand"><RefreshCw size={14} /> {t('settings.branding.refreshPreview')}</button>
                    </div>
                  </div>
                </div>
              </div>
              <Button type="submit" disabled={saving}>{t('settings.branding.save')}</Button>
            </Card>
          </div>
          <Card className="h-fit p-5">
            <h2 className="font-black">{t('settings.branding.preview')}</h2>
            <div className="mt-4 rounded-lg border border-line p-5" style={{ background: '#fbf8f2' }}>
              <div className="h-2 rounded" style={{ background: branding.primaryColor }} />
              <p className="mt-3 text-2xl font-black" style={{ color: branding.primaryColor }}>{general.siteNameTe || data.tenant.name}</p>
              <p className="text-xs text-muted">{general.taglineTe || t('settings.branding.previewTagline')}</p>
              <button className="mt-3 rounded px-3 py-1.5 text-xs font-bold text-white" style={{ background: branding.primaryColor }}>{t('settings.branding.previewRead')}</button>
              <span className="ml-2 text-xs" style={{ color: branding.accentColor }}>{t('settings.branding.previewBreaking')}</span>
            </div>
            <div className="mt-4 rounded-[28px] border-[6px] border-neutral-900 bg-neutral-950 p-4 text-center text-white">
              <div className="mx-auto grid h-20 w-20 place-items-center overflow-hidden rounded-[22px] bg-white/10 shadow-lg"><img src={iconSrc + '?s=192&v=' + iconVersion} alt={t('settings.branding.preview')} className="h-full w-full object-cover" /></div>
              <p className="mt-3 truncate text-sm font-black">{previewName || t('settings.branding.previewAppName')}</p>
              <p className="text-[10px] text-white/50">{data.tenant.slug}.localtest.me</p>
              <p className="mt-3 inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold text-white/70"><Smartphone size={11} /> {t('settings.branding.previewHomeScreen')}</p>
            </div>
            <p className="mt-3 text-[11px] leading-5 text-muted">{t('settings.branding.previewNote')}</p>
          </Card>
        </form>
      ) : null}
      {tab === 'domains' ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
          <div className="space-y-3">
            {domains.map((dm) => (
              <Card key={dm.id} className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold">{dm.domain}</h3>
                      <span className="rounded bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-muted">{kindLabel(dm.kind)}</span>
                      {dm.isPrimary ? <span className="rounded bg-brand px-2 py-0.5 text-[10px] font-bold text-white">{t('settings.domains.primary')}</span> : null}
                      <StatusBadge status={dm.status} />
                    </div>
                    <a href={dm.url} target="_blank" rel="noreferrer" className="text-xs text-brand">{dm.url}</a>
                    <p className="mt-1 text-[11px] text-muted">{t('settings.domains.ssl')}: {statusLabel(dm.sslStatus)}{dm.expiresAt ? ' · ' + t('settings.domains.expires') + ' ' + d(dm.expiresAt) : ''}</p>
                    {dm.failureReason ? <p className="mt-1 text-xs text-red-700">{dm.failureReason}</p> : null}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {!dm.isPrimary && ['verified', 'provisioning', 'ssl_active'].includes(dm.status) ? <Button variant="secondary" onClick={() => primaryDomain(dm.id)}>{t('settings.domains.makePrimary')}</Button> : null}
                    {dm.status !== 'verified' && dm.status !== 'ssl_active' && dm.kind !== 'platform' ? <Button variant="secondary" onClick={() => verifyDomain(dm.id)}>{t('settings.domains.verify')}</Button> : null}
                    {dm.kind !== 'platform' ? <Button variant="danger" onClick={() => removeDomain(dm.id)}>{t('settings.domains.delete')}</Button> : null}
                  </div>
                </div>
                {dm.status === 'pending_dns' || dm.status === 'failed' ? (
                  <div className="mt-3 rounded bg-[#faf7f0] p-3 text-xs">
                    <p className="font-bold">{t('settings.domains.addRecordTitle')}</p>
                    {(dm.instructions.records ?? []).map((record) => <p key={record.type + record.name} className="mt-1 font-mono">{record.type} {record.name} → {record.value}</p>)}
                    <p className="mt-1 text-muted">{t('settings.domains.note')}</p>
                  </div>
                ) : null}
              </Card>
            ))}
            {!domains.length ? <p className="rounded border border-dashed border-line bg-white p-8 text-center text-sm text-muted">{t('settings.domains.empty')}</p> : null}
          </div>
          <Card className="h-fit p-5">
            <h2 className="font-black">{t('settings.domains.title')}</h2>
            <p className="mt-1 text-xs text-muted">{t('settings.domains.allowance', { count: data.limits.customDomains })}</p>
            <form onSubmit={addDomain} className="mt-3 space-y-3">
              <Input required value={newDomain} onChange={(e) => setNewDomain(e.target.value)} placeholder="news.example.com" />
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={asAlias} onChange={(e) => setAsAlias(e.target.checked)} /> {t('settings.domains.asAlias')}</label>
              <Button type="submit" className="w-full">{asAlias ? t('settings.domains.addAlias') : t('settings.domains.add')}</Button>
            </form>
            <p className="mt-3 text-[11px] leading-5 text-muted">{t('settings.domains.note')}</p>
          </Card>
        </div>
      ) : null}
      {tab === 'billing' ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Card className="p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-muted">{t('settings.billing.currentPlan')}</p>
            <h2 className="mt-1 text-2xl font-black">{data.plan?.name ?? data.tenant.planCode}</h2>
            <p className="text-sm text-muted">{data.plan ? money(data.plan.priceMonthly) + t('settings.billing.perMonth') + (data.plan.priceAnnual ? ' · ' + money(data.plan.priceAnnual) + t('settings.billing.perYear') : '') : ''} · {statusLabel(data.tenant.status)}</p>
            <div className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
              <p>{t('settings.billing.staffSeats', { count: data.limits.staffSeats })}</p>
              <p>{t('settings.billing.storage', { gb: data.limits.storageGb, used: Math.round(Number(data.tenant.storageUsedBytes) / 1024 / 1024) })}</p>
              <p>{t('settings.billing.customDomains', { count: data.limits.customDomains })}</p>
              <p>{t('settings.billing.epaperPages', { count: data.limits.epaperPagesPerMonth })}</p>
            </div>
            {data.subscription ? <p className="mt-3 text-xs text-muted">{t('settings.billing.subscription', { status: statusLabel(data.subscription.status), date: d(data.subscription.currentPeriodEnd) })}</p> : null}
          </Card>
          <Card className="p-5">
            <h2 className="font-black">{t('settings.billing.changeTitle')}</h2>
            <p className="mt-1 text-sm leading-6 text-muted">{t('settings.billing.changeText')}</p>
            <a href="mailto:support@newsportal.local" className="mt-4 inline-block rounded bg-brand px-4 py-2 text-sm font-bold text-white">{t('settings.billing.contact')}</a>
          </Card>
        </div>
      ) : null}
      <MediaPicker open={iconPicker} title={t('settings.branding.iconPicker')} onClose={() => setIconPicker(false)} onSelect={(media) => { setIconPreview(media); touchBranding({ pwaIconKey: media.key }, true); }} />
    </div>
  );
}
