import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Constant-time check of the shared server-to-server token (`x-internal-token`).
 *
 * Used to recognise trusted internal callers (the Next.js server calling the
 * API). The token is a high-entropy secret from the environment, so comparing
 * digests in constant time neither weakens authentication nor allows a
 * timing oracle. External callers never know the token and stay subject to
 * normal rate limiting and tenant-override rules.
 */
export function isValidInternalToken(headerValue: string | string[] | undefined, expected: string): boolean {
  const value = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (!value || !expected) return false;
  const actual = createHash('sha256').update(value).digest();
  const wanted = createHash('sha256').update(expected).digest();
  return timingSafeEqual(actual, wanted);
}
