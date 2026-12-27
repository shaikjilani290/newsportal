'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client-api';
import { Button, Card, ErrorBox, Input, PageHeader, Select, Spinner, StatusBadge } from '@/components/admin/ui';
import { useI18n } from '@/components/admin/i18n-provider';
import type { TranslationKey } from '@/lib/i18n';
import { Plus, Trash2, UserCheck } from 'lucide-react';

interface User { id: string; name: string; email: string; role: string; isActive: boolean; twoFactorEnabled: boolean; lastLoginAt: string | null; createdAt: string }
interface Payload { items: User[]; seats: { used: number; limit: number } }
const roles: Array<[string, TranslationKey]> = [
  ['tenant_admin', 'role.tenant_admin'], ['editor', 'role.editor'], ['sub_editor', 'role.sub_editor'],
  ['reporter', 'role.reporter'], ['photographer', 'role.photographer'], ['epaper_operator', 'role.epaper_operator'],
  ['ad_manager', 'role.ad_manager'], ['moderator', 'role.moderator'],
];

export default function UsersPage() {
  const { t, d } = useI18n();
  const [data, setData] = useState<Payload | null>(null); const [error, setError] = useState(''); const [show, setShow] = useState(false); const [temp, setTemp] = useState(''); const [form, setForm] = useState({ name: '', email: '', role: 'reporter', password: '' });
  const load = useCallback(async () => { try { setData(await api<Payload>('/admin/users')); } catch (e) { setError(e instanceof Error ? e.message : t('common.loadFailed')); } }, [t]);
  useEffect(() => { load(); }, []);
  async function create(e: React.FormEvent) {
    e.preventDefault(); setError('');
    try { const result = await api<User & { temporaryPassword?: string }>('/admin/users', { method: 'POST', body: JSON.stringify({ ...form, password: form.password || undefined }) }); setTemp(result.temporaryPassword ?? ''); setShow(false); setForm({ name: '', email: '', role: 'reporter', password: '' }); load(); }
    catch (err) { setError(err instanceof Error ? err.message : t('users.createFailed')); }
  }
  async function toggle(user: User) { try { await api('/admin/users/' + user.id, { method: 'PATCH', body: JSON.stringify({ isActive: !user.isActive }) }); load(); } catch (e) { setError(e instanceof Error ? e.message : t('common.failed')); } }
  async function remove(user: User) { if (!window.confirm(t('users.deleteConfirm', { name: user.name }))) return; try { await api('/admin/users/' + user.id, { method: 'DELETE' }); load(); } catch (e) { setError(e instanceof Error ? e.message : t('common.failed')); } }
  if (!data) return <Spinner />;
  return (
    <div>
      <PageHeader title={t('users.title')} subtitle={t('users.seats', { used: data.seats.used, limit: data.seats.limit })} actions={<Button onClick={() => setShow(true)}><Plus size={15} className="mr-1 inline" />{t('users.add')}</Button>} />
      {error ? <ErrorBox message={error} /> : null}{temp ? <div className="mb-4 rounded border border-amber-200 bg-amber-50 p-3 text-sm"><p className="font-bold">{t('users.tempPassword')}</p><code className="mt-1 block select-all rounded bg-white p-2 font-mono">{temp}</code></div> : null}
      <Card className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b border-line bg-[#faf7f0] text-[11px] uppercase tracking-wider text-muted"><tr><th className="p-3">{t('common.name')}</th><th className="p-3">{t('common.email')}</th><th className="p-3">{t('common.role')}</th><th className="p-3">{t('users.twoFactor')}</th><th className="p-3">{t('users.lastLogin')}</th><th className="p-3">{t('common.status')}</th><th className="p-3" /></tr></thead><tbody className="divide-y divide-line">{data.items.filter((u) => u.role !== 'reader').map((u) => <tr key={u.id}><td className="p-3 font-semibold">{u.name}</td><td className="p-3 text-xs text-muted">{u.email}</td><td className="p-3 text-xs">{roles.find((r) => r[0] === u.role) ? t(roles.find((r) => r[0] === u.role)![1]) : u.role}</td><td className="p-3 text-xs">{u.twoFactorEnabled ? <span className="text-green-700">{t('common.on')}</span> : <span className="text-muted">{t('common.off')}</span>}</td><td className="p-3 text-xs text-muted">{u.lastLoginAt ? d(u.lastLoginAt) : t('common.never')}</td><td className="p-3"><button onClick={() => toggle(u)}><StatusBadge status={u.isActive ? 'active' : 'disabled'} /></button></td><td className="p-3"><div className="flex justify-end gap-1"><button onClick={() => toggle(u)} className="rounded p-1.5 text-muted hover:bg-neutral-100" title={u.isActive ? t('users.deactivate') : t('users.activate')}><UserCheck size={15} /></button><button onClick={() => remove(u)} aria-label={t('common.delete')} className="rounded p-1.5 text-neutral-400 hover:text-red-700"><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></Card>
      {show ? <div className="fixed inset-0 z-[70] grid place-items-center bg-black/40 p-4"><form onSubmit={create} className="w-full max-w-md rounded-lg bg-white p-5"><h2 className="text-lg font-black">{t('users.newMember')}</h2><div className="mt-4 space-y-3"><Input label={t('common.name')} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /><Input type="email" label={t('common.email')} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /><Select label={t('common.role')} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{roles.map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}</Select><Input type="password" label={t('users.passwordOptional')} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div><div className="mt-5 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setShow(false)}>{t('common.cancel')}</Button><Button type="submit">{t('common.create')}</Button></div></form></div> : null}
    </div>
  );
}
