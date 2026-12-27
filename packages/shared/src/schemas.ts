import { z } from 'zod';
import { ALL_ROLES, ARTICLE_STATUSES, COMMENT_STATUSES, DASHBOARD_LANGUAGES, PLAN_CODES, SUPPORTED_LOCALES } from './constants';
import { isSafeHttpUrl, safeRedirectPath } from './url';

const safeHttpUrlSchema = z.string().trim().max(2000).refine((v) => isSafeHttpUrl(v), 'Enter a valid http(s) URL');
const safeOptionalHttpUrlSchema = z.union([safeHttpUrlSchema, z.literal(''), z.null()]).optional();
const safeInternalPathSchema = z.string().trim().min(1).max(500).refine(
  (v) => safeRedirectPath(v, '') === v,
  'Enter a site-relative path that starts with a single /',
);

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128)
  .regex(/[A-Z]/, 'Include an uppercase letter')
  .regex(/[a-z]/, 'Include a lowercase letter')
  .regex(/[0-9]/, 'Include a number')
  .regex(/[^A-Za-z0-9]/, 'Include a symbol');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  totp: z.string().regex(/^\d{6}$/).optional(),
});
export const refreshSchema = z.object({ refreshToken: z.string().min(10).optional() });
export const registerReaderSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  password: passwordSchema,
});
export const otpRequestSchema = z.object({ email: emailSchema });
export const otpVerifySchema = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/) });

export const tenantSignupSchema = z.object({
  organization: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(50)
    .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/),
  adminName: z.string().trim().min(2).max(80),
  adminEmail: emailSchema,
  password: passwordSchema,
  language: z.enum(['te', 'en']).default('te'),
  region: z.string().trim().max(80).default('Telangana'),
  theme: z.string().trim().max(40).default('classic'),
  template: z.enum(['telangana', 'andhra', 'national']).default('telangana'),
  logoKey: z.string().max(500).optional(),
});

export const articleSchema = z.object({
  titleTe: z.string().trim().min(3).max(300),
  titleEn: z.string().trim().max(300).optional().nullable(),
  slug: z.string().trim().max(180).optional(),
  summaryTe: z.string().trim().max(2000).optional().nullable(),
  summaryEn: z.string().trim().max(2000).optional().nullable(),
  shortSummaryTe: z.string().trim().max(400).optional().nullable(),
  bodyTe: z.string().min(1),
  bodyEn: z.string().optional().nullable(),
  categoryId: z.string().uuid(),
  districtId: z.string().uuid().optional().nullable(),
  authorId: z.string().uuid().optional().nullable(),
  imageId: z.string().uuid().optional().nullable(),
  mobileImageId: z.string().uuid().optional().nullable(),
  imageCaption: z.string().max(500).optional().nullable(),
  imageCredit: z.string().max(200).optional().nullable(),
  tags: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  status: z.enum(ARTICLE_STATUSES).default('draft'),
  isBreaking: z.boolean().default(false),
  sendPush: z.boolean().default(false),
  publishedAt: z.string().datetime().optional().nullable(),
  seoTitle: z.string().max(200).optional().nullable(),
  seoDescription: z.string().max(400).optional().nullable(),
  canonicalUrl: z.string().trim().max(500).refine((v) => v === '' || isSafeHttpUrl(v), 'Enter a valid http(s) URL').optional().nullable(),
  allowComments: z.boolean().default(true),
  isPremium: z.boolean().default(false),
  contentLanguage: z.enum(SUPPORTED_LOCALES).optional(),
});

export const spotNewsSchema = z.object({
  headlineTe: z.string().trim().min(3).max(300),
  summaryTe: z
    .string()
    .trim()
    .min(20, 'Summary is too short')
    .max(1500)
    .refine((v) => v.split(/\s+/).filter(Boolean).length <= 100, 'Summary must be at most 100 words'),
  categoryId: z.string().uuid(),
  districtId: z.string().uuid().optional().nullable(),
  imageId: z.string().uuid().optional().nullable(),
  videoUrl: safeOptionalHttpUrlSchema,
  audioId: z.string().uuid().optional().nullable(),
  credit: z.string().trim().max(120).optional().nullable(),
  isBreaking: z.boolean().default(false),
  publishNow: z.boolean().default(true),
  scheduledAt: z.string().datetime().optional().nullable(),
});

export const tipSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^[0-9+ -]{7,18}$/),
  message: z.string().trim().min(10).max(2000),
  mediaId: z.string().uuid().optional().nullable(),
  honeypot: z.string().max(0).optional(),
});

export const commentSchema = z.object({
  articleId: z.string().uuid(),
  body: z.string().trim().min(2).max(2000),
  parentId: z.string().uuid().optional().nullable(),
  honeypot: z.string().max(0).optional(),
});

const dashboardLanguageSchema = z.enum(['en', 'te']);
const publicLanguageSchema = z.enum(SUPPORTED_LOCALES);

export const domainSchema = z.object({
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .min(4, 'Enter a valid domain')
    .max(253, 'Domain name is too long')
    .regex(/^(?!-)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, 'Enter a valid domain, for example news.example.com'),
  alias: z.boolean().optional(),
});

export const userPreferencesSchema = z.object({
  dashboardLanguage: dashboardLanguageSchema.optional(),
  readerLanguage: z.enum(SUPPORTED_LOCALES).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
});

export const couponSchema = z.object({
  code: z.string().trim().toUpperCase().min(3).max(40).regex(/^[A-Z0-9_-]+$/, 'Use letters, numbers, hyphen or underscore'),
  description: z.string().trim().max(200).optional().nullable(),
  percentOff: z.number().int().min(0).max(100).default(0),
  amountOff: z.number().int().min(0).default(0),
  appliesToPlan: z.enum(PLAN_CODES).optional().nullable(),
  maxRedemptions: z.number().int().min(1).optional().nullable(),
  startsAt: z.string().datetime().optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
  isActive: z.boolean().default(true),
});

export const subscriptionChangeSchema = z.object({
  planCode: z.enum(PLAN_CODES),
  interval: z.enum(['monthly', 'yearly']).default('monthly'),
  months: z.number().int().min(1).max(36).optional(),
  couponCode: z.string().trim().toUpperCase().max(40).optional(),
  startTrial: z.boolean().optional(),
  markPaid: z.boolean().optional().default(true),
});

export const onboardingStartSchema = z.object({
  organization: z.string().trim().min(2).max(120),
  slug: z.string().trim().toLowerCase().min(3).max(50).regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/),
  legalName: z.string().trim().max(160).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  gstin: z.string().trim().max(20).optional().nullable(),
  region: z.string().trim().max(80).default('Telangana'),
  adminName: z.string().trim().min(2).max(100),
  adminEmail: emailSchema,
  password: passwordSchema,
  planCode: z.enum(PLAN_CODES).default('starter'),
  interval: z.enum(['monthly', 'yearly']).default('monthly'),
  publicLanguage: z.enum(SUPPORTED_LOCALES).default('te'),
  contentLanguage: z.enum(SUPPORTED_LOCALES).default('te'),
  theme: z.string().trim().max(40).default('classic'),
  domainMode: z.enum(['platform', 'custom']).default('platform'),
  customDomain: z.string().trim().max(253).optional().nullable(),
});

export const onboardingBrandingSchema = z.object({
  logoKey: z.string().max(500).optional().nullable(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  pwaShortName: z.string().trim().max(24).optional().nullable(),
  siteName: z.string().trim().max(120).optional(),
  tagline: z.string().trim().max(200).optional().nullable(),
});

export const platformSettingsSchema = z.object({
  superAdminLanguage: z.enum(DASHBOARD_LANGUAGES.map((l) => l.code) as ['en', 'te']).optional(),
  defaultDashboardLanguage: dashboardLanguageSchema.optional(),
  defaultPublicLanguage: publicLanguageSchema.optional(),
  defaultContentLanguage: publicLanguageSchema.optional(),
  supportEmail: emailSchema.optional(),
  domainAutoRenew: z.boolean().optional(),
  invoicePrefix: z.string().trim().max(12).regex(/^[A-Z0-9-]+$/).optional(),
  gstPercent: z.number().min(0).max(50).optional(),
  sslRenewBeforeDays: z.number().int().min(1).max(90).optional(),
});

export const categorySchema = z.object({
  nameTe: z.string().trim().min(1).max(80),
  nameEn: z.string().trim().min(1).max(80),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/).max(80).optional(),
  descriptionTe: z.string().max(500).optional().nullable(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#b91c1c'),
  sortOrder: z.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
  showInMenu: z.boolean().default(true),
});

export const districtSchema = z.object({
  name: z.string().trim().min(2).max(80),
  state: z.enum(['Andhra Pradesh', 'Telangana']),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/).max(80).optional(),
  isActive: z.boolean().default(true),
});

export const menuItemSchema = z.object({
  labelTe: z.string().trim().min(1).max(80),
  labelEn: z.string().trim().max(80).optional(),
  url: z.string().trim().min(1).max(500).refine(
    (v) => safeRedirectPath(v, '') === v || isSafeHttpUrl(v),
    'Menu links must be a site path (/category/news) or an http(s) URL',
  ),
  children: z.array(z.any()).max(30).default([]),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});
export const menuSchema = z.object({ name: z.string().trim().min(1).max(80), items: z.array(menuItemSchema).max(100) });

export const homepageBlockSchema = z.object({
  type: z.enum(['breaking','hero','latest','popular','category','photos','videos','webstories','podcasts','cartoon','horoscope','ad','custom']),
  titleTe: z.string().max(100).optional().nullable(),
  titleEn: z.string().max(100).optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  sortOrder: z.number().int().min(0).max(999),
  isActive: z.boolean().default(true),
  config: z.record(z.any()).default({}),
});
export const homepageLayoutSchema = z.object({ blocks: z.array(homepageBlockSchema).max(40) });

export const settingsSchema = z.object({
  siteNameTe: z.string().max(120).optional(),
  siteNameEn: z.string().max(120).optional(),
  taglineTe: z.string().max(200).optional(),
  taglineEn: z.string().max(200).optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  theme: z.enum(['classic','modern','midnight']).optional(),
  language: z.enum(['te','en']).optional(),
  publicLanguage: z.enum(['te','en']).optional(),
  contentLanguage: z.enum(['te','en']).optional(),
  dashboardLanguage: z.enum(['en','te']).optional(),
  readerLanguage: z.enum(['te','en']).optional(),
  extraStorageGb: z.number().int().min(0).max(1000).optional(),
  timezone: z.string().max(60).optional(),
  analyticsGaId: z.string().max(40).optional().nullable(),
  social: z.record(safeOptionalHttpUrlSchema).optional(),
  liveTvUrl: safeOptionalHttpUrlSchema,
  senderName: z.string().max(120).optional(),
  senderEmail: emailSchema.optional(),
  razorpayKeyId: z.string().max(120).optional().nullable(),
  razorpayKeySecret: z.string().max(200).optional().nullable(),
  customCss: z.string().max(20000).optional().nullable(),
  breakingExpiryHours: z.number().int().min(1).max(168).optional(),
  trustReporterAutoPublish: z.boolean().optional(),
  commentsEnabled: z.boolean().optional(),
  epaperFreeDays: z.number().int().min(0).max(365).optional(),
  adsenseClient: z.string().max(120).optional().nullable(),
});
export const brandingSchema = z.object({
  logoKey: z.string().max(500).optional().nullable(),
  logoDarkKey: z.string().max(500).optional().nullable(),
  faviconKey: z.string().max(500).optional().nullable(),
  pwaIconKey: z.string().max(500).optional().nullable(),
  pwaShortName: z.string().trim().max(24).optional().nullable(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  theme: z.enum(['classic','modern','midnight']).optional(),
  customCss: z.string().max(20000).optional().nullable(),
});

export const userCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  role: z.enum(ALL_ROLES),
  password: passwordSchema.optional(),
  isTrustedReporter: z.boolean().default(false),
});
export const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  role: z.enum(ALL_ROLES).optional(),
  isActive: z.boolean().optional(),
  isTrustedReporter: z.boolean().optional(),
  password: passwordSchema.optional(),
});

export const planSchema = z.object({
  code: z.enum(PLAN_CODES),
  name: z.string().min(2).max(80),
  description: z.string().max(500).optional().nullable(),
  priceMonthly: z.number().int().min(0),
  priceYearly: z.number().int().min(0).default(0),
  includesDomain: z.boolean().default(false),
  features: z.array(z.string().max(120)).max(30).optional().nullable(),
  staffSeats: z.number().int().min(1),
  articlesPerMonth: z.number().int().min(10),
  storageGb: z.number().int().min(1),
  epaperPagesPerMonth: z.number().int().min(0),
  customDomains: z.number().int().min(0),
  pushesPerMonth: z.number().int().min(0),
  whiteLabel: z.boolean(),
  trialDays: z.number().int().min(0).max(90),
  graceDays: z.number().int().min(0).max(60).default(7),
  extraStoragePrice: z.number().int().min(0).default(0),
  domainRegistrationPrice: z.number().int().min(0).default(0),
  domainRenewalPrice: z.number().int().min(0).default(0),
  currency: z.string().length(3).default('INR'),
});

export const epaperEditionSchema = z.object({
  editionName: z.string().trim().min(2).max(100),
  editionSlug: z.string().trim().regex(/^[a-z0-9-]+$/).max(80),
  publishDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isPremium: z.boolean().default(false),
});
export const clipSchema = z.object({
  pageId: z.string().uuid(),
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  width: z.number().int().min(40).max(3000),
  height: z.number().int().min(40).max(3000),
});
export const subscriptionSchema = z.object({
  planCode: z.enum(PLAN_CODES),
  interval: z.enum(['monthly','yearly']).default('monthly'),
});
export const readerSubscriptionSchema = z.object({ priceInr: z.number().int().min(1).max(100000) });
export const adSchema = z.object({
  name: z.string().min(2).max(100),
  slot: z.enum(['header','home-middle','article-top','article-bottom','sidebar','epaper','footer','sticky-mobile']),
  type: z.enum(['image','html','adsense']),
  imageKey: z.string().max(500).optional().nullable(),
  targetUrl: safeOptionalHttpUrlSchema,
  html: z.string().max(5000).optional().nullable(),
  adsenseCode: z.string().max(5000).optional().nullable(),
  startsAt: z.string().datetime().optional().nullable(),
  endsAt: z.string().datetime().optional().nullable(),
  isActive: z.boolean().default(true),
});
export const pushSchema = z.object({
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(3).max(500),
  url: z.string().trim().min(1).max(500).refine(
    (v) => safeRedirectPath(v, '') === v || isSafeHttpUrl(v),
    'Push links must be a site path (/) or an http(s) URL',
  ).default('/'),
  topics: z.array(z.string().max(50)).max(20).default([]),
  articleId: z.string().uuid().optional().nullable(),
});
export const redirectSchema = z.object({
  fromPath: safeInternalPathSchema,
  toPath: z.string().trim().min(1).max(500).refine(
    (v) => safeRedirectPath(v, '') === v || isSafeHttpUrl(v),
    'Redirects must target a site path (/news) or an http(s) URL',
  ),
  statusCode: z.union([z.literal(301), z.literal(302), z.literal(308)]).default(301),
});
export const pageSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9-]+$/).max(80),
  titleTe: z.string().trim().min(1).max(200),
  titleEn: z.string().trim().max(200).optional().nullable(),
  bodyTe: z.string().min(1),
  bodyEn: z.string().optional().nullable(),
  isPublished: z.boolean().default(true),
});
export const webStorySchema = z.object({
  titleTe: z.string().trim().min(3).max(200),
  slug: z.string().trim().max(180).optional(),
  coverImageKey: z.string().max(500).optional().nullable(),
  slides: z.array(z.object({ imageKey: z.string().min(1), captionTe: z.string().max(500).optional() })).min(1).max(20),
  isPublished: z.boolean().default(false),
});
export const videoSchema = z.object({
  titleTe: z.string().trim().min(3).max(200),
  source: z.enum(['youtube','hls']),
  sourceUrl: safeHttpUrlSchema,
  thumbnailKey: z.string().max(500).optional().nullable(),
  categoryId: z.string().uuid().optional().nullable(),
  isPublished: z.boolean().default(false),
});
export const podcastSchema = z.object({
  titleTe: z.string().trim().min(3).max(200),
  descriptionTe: z.string().max(2000).optional().nullable(),
  audioKey: z.string().max(500),
  coverKey: z.string().max(500).optional().nullable(),
  isPublished: z.boolean().default(false),
});
export const cartoonSchema = z.object({
  titleTe: z.string().trim().min(2).max(200),
  imageKey: z.string().max(500),
  artist: z.string().max(100).optional().nullable(),
  publishDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isPublished: z.boolean().default(true),
});
export const horoscopeSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  entries: z.array(z.object({ sign: z.string().max(30), textTe: z.string().min(5).max(2000) })).length(12),
});
export const gallerySchema = z.object({
  titleTe: z.string().trim().min(3).max(200),
  slug: z.string().trim().max(180).optional(),
  coverImageKey: z.string().max(500).optional().nullable(),
  mediaIds: z.array(z.string().uuid()).min(1).max(50),
  isPublished: z.boolean().default(false),
});
export const newsletterSchema = z.object({ email: emailSchema, name: z.string().max(80).optional() });
export const mobilePrefsSchema = z.object({
  language: z.enum(['te', 'en']).default('te'),
  theme: z.enum(['light', 'dark', 'system']).default('light'),
  viewMode: z.enum(['short', 'list']).default('short'),
  state: z.string().trim().max(60).default(''),
  district: z.string().trim().max(80).default(''),
  area: z.string().trim().max(80).default(''),
  categories: z.array(z.string().trim().max(80)).max(30).default([]),
  breakingAlerts: z.boolean().default(false),
  dailyDigest: z.boolean().default(false),
  epaperAlerts: z.boolean().default(false),
});
export const readerPreferencesSchema = z.object({
  language: z.enum(['te', 'en']).optional(),
  districts: z.array(z.string().max(80)).max(40).optional(),
  categories: z.array(z.string().max(80)).max(40).optional(),
  breakingAlerts: z.boolean().optional(),
  dailyDigest: z.boolean().optional(),
  epaperAlerts: z.boolean().optional(),
  mobile: mobilePrefsSchema.optional(),
});
export const preferenceSchema = z.object({ categoryIds: z.array(z.string().uuid()).max(30) });
export const tipModerationSchema = z.object({ status: z.enum(['pending','reviewed','rejected']) });
export const commentModerationSchema = z.object({ status: z.enum(COMMENT_STATUSES) });
export const domainVerifySchema = z.object({ force: z.boolean().default(false) });
export const impersonateSchema = z.object({ userId: z.string().uuid() });
export const jobRetrySchema = z.object({ id: z.string().uuid() });
export const pushTestSchema = z.object({ subscriptionId: z.string().uuid().optional() });
export const storageMigrateSchema = z.object({ from: z.enum(['local','gateway']), to: z.enum(['local','gateway']) });

export type LoginInput = z.infer<typeof loginSchema>;
export type ArticleInput = z.infer<typeof articleSchema>;
export type SpotNewsInput = z.infer<typeof spotNewsSchema>;
export type TenantSignupInput = z.infer<typeof tenantSignupSchema>;