import type { ArticleStatus, DomainStatus, Locale, UserRole, SpotStatus } from './constants';

export interface TenantPublic {
  id: string;
  slug: string;
  name: string;
  primaryDomain: string;
  logoUrl: string | null;
  branding: TenantBranding;
  settings: Record<string, unknown>;
  status: string;
  planCode: string;
}

export interface TenantBranding {
  taglineTe?: string;
  taglineEn?: string;
  primaryColor?: string;
  accentColor?: string;
  theme?: string;
  logoKey?: string;
  logoDarkKey?: string;
  faviconKey?: string;
  social?: Record<string, string>;
  liveTvUrl?: string;
  customCss?: string;
  fonts?: { telugu?: string; english?: string };
}

export interface AuthUser {
  id: string;
  tenantId: string | null;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string | null;
  permissions?: string[];
  twoFactorEnabled?: boolean;
  /** Dashboard or reader interface language for this user. */
  language?: string;
  preferences?: Record<string, unknown>;
}

export interface ArticleSummary {
  id: string;
  titleTe: string;
  titleEn: string | null;
  slug: string;
  summaryTe: string | null;
  imageUrl: string | null;
  category?: { id: string; slug: string; nameTe: string; nameEn: string } | null;
  district?: { id: string; slug: string; name: string } | null;
  publishedAt: string | null;
  isBreaking: boolean;
  views: number;
  status: ArticleStatus;
  readingMinutes?: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface TenantDomainView {
  id: string;
  domain: string;
  isPrimary: boolean;
  kind?: 'platform' | 'custom' | 'alias';
  status: DomainStatus;
  sslStatus?: string;
  sslIssuedAt?: string | null;
  sslExpiresAt?: string | null;
  expiresAt?: string | null;
  verificationToken: string;
  dnsRecords: Array<{ type: string; name: string; value: string; ttl?: number }>;
  lastCheckedAt: string | null;
}

export interface SpotNewsView {
  id: string;
  headlineTe: string;
  summaryTe: string;
  imageUrl: string | null;
  videoUrl: string | null;
  audioUrl: string | null;
  credit: string | null;
  status: SpotStatus;
  isBreaking: boolean;
  publishedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  district?: { id: string; name: string } | null;
  category?: { id: string; nameTe: string } | null;
}

export interface PublicTenantConfig {
  tenant: TenantPublic;
  menus: unknown[];
  categories: unknown[];
  districts: unknown[];
  settings: Record<string, unknown>;
  locale: Locale;
}
