import { BadRequestException } from '@nestjs/common';

/**
 * Strict hostname validation. Only lowercase letters, digits, hyphens and dots
 * are accepted and every label must be a valid DNS label. This rejects URLs,
 * paths, spaces, shell metacharacters, ports, IPs and underscores so the value
 * can never be used for command injection or header injection.
 */
const DOMAIN_PATTERN = /^(?!-)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function normalizeDomain(raw: string): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '');
}

export function isValidDomain(input: string): boolean {
  const domain = normalizeDomain(input);
  if (domain.length < 4 || domain.length > 253) return false;
  if (!DOMAIN_PATTERN.test(domain)) return false;
  if (domain.split('.').some((label) => label.length > 63)) return false;
  // Reject IPv4-looking hosts.
  if (/^\d+(?:\.\d+){3}$/.test(domain)) return false;
  return true;
}

export function assertSafeDomain(input: string): string {
  const domain = normalizeDomain(input);
  if (!isValidDomain(domain)) {
    throw new BadRequestException('Enter a valid domain, for example news.example.com');
  }
  return domain;
}

/** Parent domain of a hostname (example.com for news.example.com). */
export function baseDomain(domain: string): string {
  const parts = domain.split('.');
  return parts.length <= 2 ? domain : parts.slice(-2).join('.');
}
