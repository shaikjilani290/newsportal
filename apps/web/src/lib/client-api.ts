'use client';
import type { AuthUser } from './types';

export function apiBase(): string {
  // Always stay on the current origin. In production Caddy and in local dev the
  // Next.js rewrite both proxy /api to the NestJS service, which keeps tenant
  // host resolution and httpOnly cookies working without CORS.
  return '/api';
}

export class ApiError extends Error {
  status: number;
  details: unknown;
  constructor(message: string, status: number, details?: unknown) { super(message); this.status = status; this.details = details; }
}

function cookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.split('; ').find((row) => row.startsWith(name + '='));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : '';
}

let refreshing: Promise<boolean> | null = null;
async function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = fetch(apiBase() + '/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: '{}' })
      .then((r) => r.ok).catch(() => false).finally(() => { refreshing = null; });
  }
  return refreshing;
}

export async function api<T>(path: string, options: RequestInit & { retry?: boolean } = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && options.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers.set('x-csrf-token', cookie('tn_csrf'));
  let response = await fetch(apiBase() + path, { ...options, headers, credentials: 'include', cache: 'no-store' });
  if (response.status === 401 && options.retry !== false && !path.startsWith('/auth/')) {
    if (await refreshSession()) {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers.set('x-csrf-token', cookie('tn_csrf'));
      response = await fetch(apiBase() + path, { ...options, headers, credentials: 'include', cache: 'no-store' });
    }
  }
  const text = await response.text();
  let payload: unknown = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = text; }
  if (!response.ok) {
    const record = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
    const message = Array.isArray(record.message) ? (record.message as string[]).join(', ') : String(record.message ?? response.statusText);
    throw new ApiError(message, response.status, payload);
  }
  return payload as T;
}

export async function currentUser(): Promise<AuthUser | null> {
  try { return (await api<{ user: AuthUser }>('/auth/me')).user; } catch { return null; }
}

export function login(payload: { email: string; password: string; totp?: string }) {
  return api<{ user: AuthUser; csrfToken: string }>('/auth/login', { method: 'POST', body: JSON.stringify(payload), retry: false });
}
export function register(payload: { name: string; email: string; password: string }) {
  return api<{ user: AuthUser; csrfToken: string }>('/auth/reader/register', { method: 'POST', body: JSON.stringify(payload), retry: false });
}
export function logout() { return api<{ ok: boolean }>('/auth/logout', { method: 'POST' }); }
export function uploadMedia(file: File, meta?: { alt?: string; caption?: string }) {
  const form = new FormData();
  form.append('file', file);
  if (meta?.alt) form.append('alt', meta.alt);
  if (meta?.caption) form.append('caption', meta.caption);
  return api<{ id: string; url: string; variants: Record<string, string>; width: number; height: number }>('/admin/media', { method: 'POST', body: form });
}