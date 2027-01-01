export const PLATFORM_NAME = 'Telugu News Platform';
export const DEFAULT_LOCALE = 'te' as const;
export const SUPPORTED_LOCALES = ['te', 'en'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

/**
 * Language registries. New languages are added here and in the dashboard
 * dictionaries only; no component hardcodes a language list.
 */
export const DASHBOARD_LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
] as const;
export type DashboardLanguage = (typeof DASHBOARD_LANGUAGES)[number]['code'];
export const DEFAULT_DASHBOARD_LANGUAGE: DashboardLanguage = 'en';
export const DEFAULT_SUPERADMIN_LANGUAGE = 'en' as const;
export const CONTENT_LANGUAGES = [
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'en', label: 'English', nativeLabel: 'English' },
] as const;
export type ContentLanguage = (typeof CONTENT_LANGUAGES)[number]['code'];

export const TIMEZONE = 'Asia/Kolkata';
export const PAGE_SIZE = 12;

export const RESERVED_SUBDOMAINS = [
  'www','admin','api','app','mail','media','platform','static','cdn','assets','docs',
  'support','status','blog','help','billing','dashboard','superadmin','storage','gateway',
  'smtp','imap','pop','ftp','ns1','ns2','dev','staging','test','demo','download','uploads',
] as const;

export const STAFF_ROLES = [
  'tenant_admin','editor','sub_editor','reporter','photographer','epaper_operator','ad_manager',
] as const;
export const READER_ROLE = 'reader' as const;
export const SUPER_ADMIN_ROLE = 'super_admin' as const;

export const ALL_ROLES = [SUPER_ADMIN_ROLE, ...STAFF_ROLES, READER_ROLE] as const;
export type UserRole = (typeof ALL_ROLES)[number];

export const ARTICLE_STATUSES = ['draft','review','scheduled','published','archived'] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export const SPOT_STATUSES = ['pending','approved','rejected','published'] as const;
export type SpotStatus = (typeof SPOT_STATUSES)[number];

export const DOMAIN_STATUSES = ['pending_dns','verified','provisioning','ssl_active','failed','suspended','expired'] as const;
export type DomainStatus = (typeof DOMAIN_STATUSES)[number];
export const SSL_STATUSES = ['none','pending','issued','renewing','failed','expired'] as const;
export type SslStatus = (typeof SSL_STATUSES)[number];
export const DOMAIN_KINDS = ['platform','custom','alias'] as const;
export type DomainKind = (typeof DOMAIN_KINDS)[number];
export const BILLING_INTERVALS = ['monthly','yearly'] as const;
export type BillingInterval = (typeof BILLING_INTERVALS)[number];
export const PLATFORM_STATUSES = ['onboarding','trial','active','past_due','suspended','deleted'] as const;

export const COMMENT_STATUSES = ['pending','approved','rejected'] as const;
export const SUBSCRIPTION_STATUSES = ['trialing','active','past_due','suspended','cancelled'] as const;
export const TENANT_STATUSES = ['trial','active','past_due','suspended','deleted'] as const;

export const PLAN_CODES = ['free','starter','growth','publisher'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export const PERMISSIONS = [
  'dashboard.view',
  'article.read','article.create','article.update','article.publish','article.delete',
  'spot.create','spot.approve','spot.publish',
  'epaper.read','epaper.manage','epaper.download',
  'media.manage','taxonomy.manage','menu.manage','homepage.manage',
  'comment.moderate','tip.moderate','push.manage','ad.manage','page.manage',
  'user.manage','settings.manage','billing.manage','domain.manage','audit.view',
  'analytics.view','reader.manage',
  'platform.tenants','platform.plans','platform.settings','platform.analytics',
  'platform.domains','platform.storage','platform.jobs','platform.billing','platform.impersonate',
  'platform.audit',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  super_admin: [...PERMISSIONS],
  tenant_admin: [
    'dashboard.view','article.read','article.create','article.update','article.publish','article.delete',
    'spot.create','spot.approve','spot.publish','epaper.read','epaper.manage','epaper.download',
    'media.manage','taxonomy.manage','menu.manage','homepage.manage','comment.moderate','tip.moderate',
    'push.manage','ad.manage','page.manage','user.manage','settings.manage','billing.manage',
    'domain.manage','audit.view','analytics.view','reader.manage',
  ],
  editor: [
    'dashboard.view','article.read','article.create','article.update','article.publish','article.delete',
    'spot.create','spot.approve','spot.publish','epaper.read','media.manage','taxonomy.manage',
    'menu.manage','homepage.manage','comment.moderate','tip.moderate','push.manage','page.manage',
    'analytics.view',
  ],
  sub_editor: [
    'dashboard.view','article.read','article.create','article.update','article.publish','spot.create',
    'spot.approve','epaper.read','media.manage','comment.moderate','tip.moderate','analytics.view',
  ],
  reporter: ['dashboard.view','article.read','article.create','article.update','spot.create','media.manage'],
  photographer: ['dashboard.view','article.read','media.manage'],
  epaper_operator: ['dashboard.view','epaper.read','epaper.manage','epaper.download'],
  ad_manager: ['dashboard.view','ad.manage','analytics.view'],
  reader: [],
};

export const CATEGORY_SEEDS = [
  { slug: 'politics', te: 'రాజకీయం', en: 'Politics', color: '#b91c1c', sortOrder: 1 },
  { slug: 'andhra-pradesh', te: 'ఆంధ్రప్రదేశ్', en: 'Andhra Pradesh', color: '#0f766e', sortOrder: 2 },
  { slug: 'telangana', te: 'తెలంగాణ', en: 'Telangana', color: '#7c3aed', sortOrder: 3 },
  { slug: 'cinema', te: 'సినిమా', en: 'Cinema', color: '#be185d', sortOrder: 4 },
  { slug: 'sports', te: 'క్రీడలు', en: 'Sports', color: '#0369a1', sortOrder: 5 },
  { slug: 'business', te: 'వ్యాపారం', en: 'Business', color: '#a16207', sortOrder: 6 },
  { slug: 'family', te: 'కుటుంబం', en: 'Family', color: '#9a3412', sortOrder: 7 },
  { slug: 'international', te: 'అంతర్జాతీయం', en: 'International', color: '#334155', sortOrder: 8 },
  { slug: 'photo-gallery', te: 'ఫోటోలు', en: 'Photo Gallery', color: '#0e7490', sortOrder: 9 },
  { slug: 'videos', te: 'వీడియోలు', en: 'Videos', color: '#b45309', sortOrder: 10 },
  { slug: 'web-stories', te: 'వెబ్ స్టోరీస్', en: 'Web Stories', color: '#6d28d9', sortOrder: 11 },
  { slug: 'podcasts', te: 'పాడ్కాస్ట్లు', en: 'Podcasts', color: '#047857', sortOrder: 12 },
  { slug: 'cartoon', te: 'కార్టూన్', en: 'Cartoon', color: '#475569', sortOrder: 13 },
  { slug: 'horoscope', te: 'రాశిఫలాలు', en: 'Horoscope', color: '#c2410c', sortOrder: 14 },
  { slug: 'technology', te: 'టెక్నాలజీ', en: 'Technology', color: '#1d4ed8', sortOrder: 15 },
  { slug: 'lifestyle', te: 'జీవనశైలి', en: 'Lifestyle', color: '#9a3412', sortOrder: 16 },
  { slug: 'district', te: 'జిల్లాలు', en: 'Districts', color: '#365314', sortOrder: 17 },
  { slug: 'editorial', te: 'సంపాదకీయం', en: 'Editorial', color: '#3f3f46', sortOrder: 18 },
] as const;

export const AP_DISTRICTS = [
  'Alluri Sitharama Raju','Anakapalli','Anantapur','Annamayya','Bapatla','Chittoor',
  'East Godavari','Eluru','Guntur','Kakinada','Konaseema','Krishna','Kurnool','Nandyal',
  'Nellore','NTR','Palnadu','Parvathipuram Manyam','Prakasam','Srikakulam','Sri Sathya Sai',
  'Tirupati','Visakhapatnam','Vizianagaram','West Godavari','YSR Kadapa',
] as const;

export const TELANGANA_DISTRICTS = [
  'Adilabad','Bhadradri Kothagudem','Hanumakonda','Hyderabad','Jagtial','Jangaon',
  'Jayashankar Bhupalpally','Jogulamba Gadwal','Kamareddy','Karimnagar','Khammam',
  'Kumuram Bheem Asifabad','Mahabubabad','Mahabubnagar','Mancherial','Medak',
  'Medchal-Malkajgiri','Mulugu','Nagarkurnool','Nalgonda','Narayanpet','Nirmal',
  'Nizamabad','Peddapalli','Rajanna Sircilla','Rangareddy','Sangareddy','Siddipet',
  'Suryapet','Vikarabad','Wanaparthy','Warangal','Yadadri Bhuvanagiri',
] as const;

export const DISTRICT_SEEDS = [
  ...AP_DISTRICTS.map((name) => ({ name, state: 'Andhra Pradesh', slug: slugify(name) })),
  ...TELANGANA_DISTRICTS.map((name) => ({ name, state: 'Telangana', slug: slugify(name) })),
];

export const HOROSCOPE_SIGNS = [
  { slug: 'aries', te: 'మేషం', en: 'Aries' },
  { slug: 'taurus', te: 'వృషభం', en: 'Taurus' },
  { slug: 'gemini', te: 'మిథునం', en: 'Gemini' },
  { slug: 'cancer', te: 'కర్కాటకం', en: 'Cancer' },
  { slug: 'leo', te: 'సింహం', en: 'Leo' },
  { slug: 'virgo', te: 'కన్య', en: 'Virgo' },
  { slug: 'libra', te: 'తుల', en: 'Libra' },
  { slug: 'scorpio', te: 'వృశ్చికం', en: 'Scorpio' },
  { slug: 'sagittarius', te: 'ధనుస్సు', en: 'Sagittarius' },
  { slug: 'capricorn', te: 'మకరం', en: 'Capricorn' },
  { slug: 'aquarius', te: 'కుంభం', en: 'Aquarius' },
  { slug: 'pisces', te: 'మీనం', en: 'Pisces' },
] as const;

// Platform plan prices are stored in paise (₹1 = 100 paise).
// Starter launch price: ₹500 monthly / ₹6,000 yearly (includes one standard domain on annual billing).
export const PLAN_SEEDS = [
  { code: 'free', name: 'Free Trial', description: '14-day evaluation plan with one platform subdomain.', priceMonthly: 0, priceYearly: 0, includesDomain: false, staffSeats: 3, articlesPerMonth: 50, storageGb: 1, epaperPagesPerMonth: 0, customDomains: 0, pushesPerMonth: 500, whiteLabel: false, trialDays: 14, graceDays: 5, extraStoragePrice: 0, domainRegistrationPrice: 0, domainRenewalPrice: 0, features: ['News website', 'Platform subdomain', 'Newsroom management'] },
  { code: 'starter', name: 'Starter', description: 'Launch plan for independent newspapers. Standard domain included with annual billing.', priceMonthly: 50000, priceYearly: 600000, includesDomain: true, staffSeats: 10, articlesPerMonth: 1000, storageGb: 10, epaperPagesPerMonth: 300, customDomains: 3, pushesPerMonth: 10000, whiteLabel: false, trialDays: 14, graceDays: 7, extraStoragePrice: 10000, domainRegistrationPrice: 80000, domainRenewalPrice: 80000, features: ['Managed hosting', 'SSL certificate', 'News website', 'Branded PWA', 'E-paper', 'Newsroom management', 'Advertisement management', 'Standard domain included with annual billing'] },
  { code: 'growth', name: 'Growth', description: 'For growing newsrooms with more staff, storage and domains.', priceMonthly: 149900, priceYearly: 1499000, includesDomain: true, staffSeats: 30, articlesPerMonth: 5000, storageGb: 50, epaperPagesPerMonth: 1500, customDomains: 10, pushesPerMonth: 50000, whiteLabel: true, trialDays: 14, graceDays: 7, extraStoragePrice: 10000, domainRegistrationPrice: 80000, domainRenewalPrice: 80000, features: ['Everything in Starter', 'Managed hosting', 'SSL certificate', 'News website', 'Branded PWA', 'E-paper', 'Newsroom management', 'Advertisement management', 'Priority support'] },
  { code: 'publisher', name: 'Publisher', description: 'High-volume publishing groups and multi-edition newspapers.', priceMonthly: 399900, priceYearly: 3999000, includesDomain: true, staffSeats: 150, articlesPerMonth: 30000, storageGb: 200, epaperPagesPerMonth: 10000, customDomains: 50, pushesPerMonth: 250000, whiteLabel: true, trialDays: 14, graceDays: 10, extraStoragePrice: 8000, domainRegistrationPrice: 80000, domainRenewalPrice: 80000, features: ['Everything in Growth', 'Managed hosting', 'SSL certificate', 'News website', 'Branded PWA', 'E-paper', 'Newsroom management', 'Advertisement management', 'Dedicated onboarding'] },
] as const;

export const HOMEPAGE_THEMES = [
  { id: 'classic', name: 'Classic Daily', primary: '#b91c1c', accent: '#f59e0b' },
  { id: 'modern', name: 'Modern Telugu', primary: '#0f766e', accent: '#f97316' },
  { id: 'midnight', name: 'Midnight Newsroom', primary: '#1d4ed8', accent: '#eab308' },
] as const;

export const RESERVED_PATHS = [
  'admin','api','spot-news','telugu-news','epaper','search','tag','author','district',
  'login','register','account','sitemap.xml','news-sitemap.xml','robots.txt','manifest.webmanifest','sw.js',
];

export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 120) || 'item';
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}
