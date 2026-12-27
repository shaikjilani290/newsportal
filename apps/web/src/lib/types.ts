export interface Category { id: string; slug: string; nameTe: string; nameEn: string; color: string; sortOrder: number; }
export interface District { id: string; slug: string; name: string; state: string; }
export interface MediaView { id: string; url: string; variants: Record<string, string>; width: number; height: number; alt: string | null; caption: string | null; credit: string | null; focalX: number; focalY: number; }
export interface ArticleSummary {
  id: string; titleTe: string; titleEn: string | null; slug: string; summaryTe: string | null; summaryEn: string | null;
  shortSummaryTe?: string | null; imageUrl: string | null; image: MediaView | null;
  mobileImageUrl?: string | null; mobileImage?: MediaView | null;
  category: { slug: string; nameTe: string; nameEn: string; color: string } | null;
  district: { slug: string; name: string; state?: string | null } | null; publishedAt: string; updatedAt: string; isBreaking: boolean;
  isPremium: boolean; views: number; readingMinutes: number; url: string; imageCaption?: string | null;
}
export interface ArticleDetail extends ArticleSummary {
  bodyTe: string; bodyEn: string | null; imageCaption: string | null; imageCredit: string | null;
  author: { id: string; name: string; avatarUrl: string | null } | null; tags: Array<{ slug: string; name: string }>;
  allowComments: boolean; related: ArticleSummary[]; readNext: ArticleSummary[]; comments: CommentView[];
  url: string; canonical: string; seo: { title: string; description: string }; jsonLd: Record<string, unknown>;
}
export interface CommentView { id: string; body: string; authorName: string | null; createdAt: string; parentId: string | null; }
export interface Paginated<T> { items: T[]; total: number; page: number; pageSize: number; totalPages: number; }
export interface TenantPublicConfig {
  tenant: { id: string; slug: string; name: string; primaryDomain: string | null; status: string; planCode: string; branding: Branding; settings: SiteSettings; canonicalBase: string };
  menus: Array<{ id: string; name: string; location: string; items: MenuItem[] }>;
  categories: Category[]; districts: District[]; locale: string;
}
export interface Branding { logoText?: string; logoKey?: string | null; theme?: string; primaryColor?: string; accentColor?: string; taglineTe?: string; taglineEn?: string; faviconKey?: string | null; ogImageKey?: string | null; pwaIconKey?: string | null; pwaShortName?: string | null; }
export interface MobileFeedResponse extends Paginated<ArticleSummary> { mode: string; }
export interface SpotNewsItem {
  id: string; headlineTe: string; summaryTe: string; imageUrl: string | null; image: MediaView | null;
  category: { slug: string; nameTe: string; nameEn: string; color: string } | null;
  district: { slug: string; name: string; state: string } | null;
  isBreaking: boolean; publishedAt: string; videoUrl: string | null; credit: string | null;
}
export interface SiteSettings {
  siteNameTe?: string; siteNameEn?: string; language?: string; theme?: string; primaryColor?: string; accentColor?: string;
  timezone?: string; commentsEnabled?: boolean; breakingExpiryHours?: number; epaperFreeDays?: number; aboutTe?: string;
  contactEmail?: string; contactPhone?: string; addressTe?: string; socialLinks?: Record<string, string>; newsletterEnabled?: boolean;
  adsEnabled?: boolean; seoTitle?: string; seoDescription?: string; razorpayKeyId?: string; readerSubscriptionPrice?: string;
}
export interface MenuItem { labelTe: string; labelEn?: string; url: string; children?: MenuItem[]; sortOrder?: number; isActive?: boolean; }
export interface HomePayload {
  tenant: { id: string; name: string; slug: string; branding: Branding; settings: SiteSettings };
  blocks: Array<{ id: string; type: string; titleTe: string; titleEn: string; category: Category; articles: ArticleSummary[]; config: Record<string, unknown> }>;
  breaking: ArticleSummary[]; latest: ArticleSummary[]; popular: ArticleSummary[]; categories: Category[];
  photos: ArticleSummary[]; videos: Array<{ id: string; title: string; source: string; url: string; thumbnailUrl: string | null }>;
  stories: Array<{ id: string; title: string; slug: string; coverUrl: string | null }>;
  podcasts: Array<{ id: string; title: string; audioUrl: string; coverUrl: string | null }>;
  cartoon: { id: string; title: string; imageUrl: string; artist: string } | null;
  horoscope: Array<{ sign: string; text: string; date: string }>;
  ads: Array<{ id: string; slot: string; type: string; imageUrl: string | null; targetUrl: string | null; html: string | null }>;
  notifications: Array<{ id: string; title: string; body: string; url: string; createdAt: string }>;
  epaper: { id: string; editionName: string; publishDate: string; status: string } | null;
  menu: { id: string; items: MenuItem[] } | null;
}
export interface AuthUser { id: string; name: string; email: string; role: string; tenantId: string | null; twoFactorEnabled: boolean; permissions?: string[]; language?: string; preferences?: { dashboardLanguage?: string; [key: string]: unknown }; }
