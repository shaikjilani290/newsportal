'use client';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/admin/i18n-provider';
import type { TranslationKey } from '@/lib/i18n';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-black md:text-3xl">{title}</h1>{subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}</div>{actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}</div>;
}
export function Card({ children, className, ...props }: React.HTMLAttributes<HTMLDivElement> & { children: ReactNode; className?: string }) {
  return <div className={cn('rounded-lg border border-line bg-white', className)} {...props}>{children}</div>;
}
export function Button({ children, variant = 'primary', className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost' }) {
  const styles = { primary: 'bg-brand text-white hover:bg-brand-dark', secondary: 'border border-line bg-white hover:border-brand', danger: 'bg-red-700 text-white hover:bg-red-800', ghost: 'text-muted hover:bg-neutral-100' };
  return <button className={cn('rounded px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50', styles[variant], className)} {...props}>{children}</button>;
}
export function Input({ label, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return <label className="block"><span className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted">{label}</span><input className={cn('w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-brand', className)} {...props} /></label>;
}
export function Textarea({ label, className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return <label className="block"><span className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted">{label}</span><textarea className={cn('w-full rounded border border-line px-3 py-2 text-sm outline-none focus:border-brand', className)} {...props} /></label>;
}
export function Select({ label, className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return <label className="block"><span className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted">{label}</span><select className={cn('w-full rounded border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand', className)} {...props}>{children}</select></label>;
}
export function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const colors: Record<string, string> = { published: 'bg-green-100 text-green-800', draft: 'bg-neutral-100 text-neutral-700', review: 'bg-amber-100 text-amber-800', scheduled: 'bg-blue-100 text-blue-800', archived: 'bg-neutral-200 text-neutral-600', ready: 'bg-green-100 text-green-800', processing: 'bg-blue-100 text-blue-800', failed: 'bg-red-100 text-red-800', pending: 'bg-amber-100 text-amber-800', approved: 'bg-green-100 text-green-800', rejected: 'bg-red-100 text-red-800', active: 'bg-green-100 text-green-800', disabled: 'bg-neutral-200 text-neutral-600', trial: 'bg-amber-100 text-amber-800', completed: 'bg-green-100 text-green-800', queued: 'bg-blue-100 text-blue-800', sent: 'bg-green-100 text-green-800', drafting: 'bg-neutral-100 text-neutral-700' };
  const key = ('status.' + status) as TranslationKey;
  const label = t(key) === key ? status.replaceAll('_', ' ') : t(key);
  return <span className={cn('inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide', colors[status] ?? 'bg-neutral-100 text-neutral-700')}>{label}</span>;
}
export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-line bg-white py-14 text-center"><p className="font-bold">{title}</p>{text ? <p className="mt-1 text-sm text-muted">{text}</p> : null}{action ? <div className="mt-4">{action}</div> : null}</div>;
}
export function Spinner({ label }: { label?: string }) {
  const { t } = useI18n();
  return <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted"><span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" />{label ?? t('common.loading')}</div>;
}
export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const { t } = useI18n();
  if (!open) return null;
  return <div className="fixed inset-0 z-[80] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true"><div className={cn('max-h-[90vh] w-full overflow-y-auto rounded-lg bg-white shadow-2xl', wide ? 'max-w-4xl' : 'max-w-lg')}><div className="flex items-center justify-between border-b border-line p-4"><h2 className="font-black">{title}</h2><button onClick={onClose} className="rounded p-1 text-muted hover:bg-neutral-100" aria-label={t('common.close')}>✕</button></div><div className="p-4">{children}</div></div></div>;
}
export function ErrorBox({ message }: { message: string }) {
  return <div className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">{message}</div>;
}
