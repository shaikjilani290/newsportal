/**
 * URL and redirect safety helpers shared by the API (validation, OAuth
 * redirects, stored content) and the Next.js client (login `next` handling).
 */

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/;
const BACKSLASH = /\\/;

/**
 * Accepts only same-origin absolute paths such as `/admin/articles?tab=1`.
 * Rejects protocol-relative URLs (`//evil.com`), backslash variants
 * (`/\evil.com`), scheme URLs (`javascript:`, `https://`), control
 * characters and anything that does not start with a single `/`.
 * Returns `fallback` when the input is not a safe internal path.
 */
export function safeRedirectPath(value: unknown, fallback = '/'): string {
  if (typeof value !== 'string') return fallback;
  if (CONTROL_CHARS.test(value) || BACKSLASH.test(value)) return fallback;
  const candidate = value.trim();
  if (!candidate || candidate.length > 500) return fallback;
  if (!candidate.startsWith('/') || candidate.startsWith('//')) return fallback;
  // Parse against a fixed origin so tricks like `/..//evil.com` or embedded
  // whitespace are resolved before checking the origin again.
  try {
    const base = 'http://internal.invalid';
    const parsed = new URL(candidate, base);
    if (parsed.origin !== base) return fallback;
    if (!parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) return fallback;
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return fallback;
  }
}

export function isSafeRedirectPath(value: unknown): value is string {
  return typeof value === 'string' && safeRedirectPath(value, '') === value;
}

/**
 * Accepts absolute http(s) URLs only. Anything else (javascript:, data:,
 * protocol-relative, credentials in URL, control characters) is rejected.
 */
export function isSafeHttpUrl(value: unknown, options: { allowRelative?: boolean } = {}): value is string {
  if (typeof value !== 'string') return false;
  if (CONTROL_CHARS.test(value) || BACKSLASH.test(value)) return false;
  const candidate = value.trim();
  if (!candidate || candidate.length > 2000) return false;
  if (options.allowRelative && candidate.startsWith('/') && !candidate.startsWith('//')) return true;
  try {
    const parsed = new URL(candidate);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function safeHttpUrl(value: unknown, options: { allowRelative?: boolean; fallback?: string | null } = {}): string | null {
  return isSafeHttpUrl(value, options) ? (value as string).trim() : (options.fallback ?? null);
}

/** Normalizes a URL for validation while preserving the numeric fields zod expects. */
export function urlProtocol(value: string): string {
  try {
    return new URL(value).protocol;
  } catch {
    return '';
  }
}
