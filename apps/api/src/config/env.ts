import { z } from 'zod';

const bool = z.enum(['true','false']).transform((v) => v === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development','test','production']).default('development'),
  APP_NAME: z.string().default('Telugu News Platform'),
  PLATFORM_DOMAIN: z.string().default('localtest.me'),
  PLATFORM_HOST: z.string().default('platform.localtest.me'),
  WEB_URL: z.string().url().default('http://platform.localtest.me:3000'),
  API_PORT: z.coerce.number().int().default(4000),
  TZ: z.string().default('Asia/Kolkata'),
  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().default(3310),
  DB_USER: z.string().default('newsportal'),
  DB_PASSWORD: z.string().default('newsportal_local'),
  DB_NAME: z.string().default('news_portal'),
  DB_LOGGING: bool.default('false'),
  DB_SYNCHRONIZE: bool.default('false'),
  JWT_ACCESS_SECRET: z.string().min(24),
  JWT_REFRESH_SECRET: z.string().min(24),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),
  COOKIE_DOMAIN: z.string().optional(),
  COOKIE_SECURE: bool.default('false'),
  INTERNAL_API_TOKEN: z.string().min(16),
  CSRF_SECRET: z.string().min(16),
  ENCRYPTION_KEY: z.string().min(24),
  CACHE_DRIVER: z.enum(['memory','redis']).default('memory'),
  CACHE_TTL_SECONDS: z.coerce.number().default(60),
  REDIS_URL: z.string().default('redis://127.0.0.1:6379'),
  QUEUE_DRIVER: z.enum(['mysql','redis']).default('mysql'),
  QUEUE_POLL_MS: z.coerce.number().default(1500),
  QUEUE_MAX_ATTEMPTS: z.coerce.number().default(5),
  STORAGE_DRIVER: z.enum(['local','gateway','s3']).default('local'),
  STORAGE_LOCAL_ROOT: z.string().default('./storage/uploads'),
  STORAGE_TEMP_ROOT: z.string().default('./storage/tmp'),
  STORAGE_PUBLIC_BASE_URL: z.string().default('http://127.0.0.1:4000/media'),
  MEDIA_DOMAIN: z.string().default('http://127.0.0.1:4000'),
  STORAGE_MAX_IMAGE_BYTES: z.coerce.number().default(15728640),
  STORAGE_MAX_DOCUMENT_BYTES: z.coerce.number().default(209715200),
  STORAGE_MAX_AUDIO_BYTES: z.coerce.number().default(104857600),
  STORAGE_QUOTA_GB: z.coerce.number().default(25),
  GATEWAY_URL: z.string().url().default('http://127.0.0.1:8081'),
  GATEWAY_PUBLIC_URL: z.string().url().default('http://127.0.0.1:8081/media'),
  GATEWAY_SECRET: z.string().min(16).default('local-gateway-development-secret-change-me'),
  GATEWAY_IP_ALLOWLIST: z.string().default(''),
  GATEWAY_TIMEOUT_MS: z.coerce.number().default(30000),
  GATEWAY_RETRIES: z.coerce.number().default(3),
  MAIL_DRIVER: z.enum(['log','smtp']).default('log'),
  MAIL_FROM: z.string().default('newsroom@example.test'),
  MAIL_LOG_DIR: z.string().default('./storage/mail'),
  SMTP_HOST: z.string().default('127.0.0.1'),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_USER: z.string().default(''),
  SMTP_PASSWORD: z.string().default(''),
  SMTP_SECURE: bool.default('false'),
  SEARCH_DRIVER: z.enum(['mysql','meilisearch']).default('mysql'),
  MEILISEARCH_URL: z.string().default('http://127.0.0.1:7700'),
  MEILISEARCH_KEY: z.string().default(''),
  GHOSTSCRIPT_PATH: z.string().default('gs'),
  PDFTOPPM_PATH: z.string().default('pdftoppm'),
  FFMPEG_PATH: z.string().default('ffmpeg'),
  EPAPER_HIGH_DPI: z.coerce.number().default(150),
  EPAPER_MED_DPI: z.coerce.number().default(100),
  EPAPER_THUMB_WIDTH: z.coerce.number().default(240),
  MEDIA_VARIANTS: z.string().default('320,640,1024,1600'),
  VAPID_SUBJECT: z.string().default('mailto:admin@example.test'),
  PUSH_BATCH_SIZE: z.coerce.number().default(100),
  PUSH_MAX_ATTEMPTS: z.coerce.number().default(3),
  RAZORPAY_MODE: z.enum(['test','live','mock']).default('test'),
  RAZORPAY_KEY_ID: z.string().default('rzp_test_placeholder'),
  RAZORPAY_KEY_SECRET: z.string().default('placeholder-secret'),
  RAZORPAY_WEBHOOK_SECRET: z.string().default('placeholder-webhook-secret'),
  PLATFORM_GST_PERCENT: z.coerce.number().default(18),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  GOOGLE_REDIRECT_URI: z.string().default(''),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().default(60),
  RATE_LIMIT_MAX: z.coerce.number().default(240),
  REVALIDATE_SECRET: z.string().default('local-revalidate-secret'),
  REVALIDATE_BASE_URL: z.string().url().default('http://127.0.0.1:3000'),
  MEDIA_SIGNED_TTL_SECONDS: z.coerce.number().default(3600),
  MAX_STAFF_SEATS_FALLBACK: z.coerce.number().default(5),
  MAX_UPLOAD_MB: z.coerce.number().default(15),
  STAFF_2FA_ISSUER: z.string().default('Telugu News Platform'),
  UPLOAD_TMP_DIR: z.string().default('./storage/tmp'),
  LOG_LEVEL: z.string().default('info'),
  SEED_SUPER_EMAIL: z.string().default('super@platform.local'),
  SEED_SUPER_PASSWORD: z.string().default('SuperAdmin#2026'),
  SEED_TENANT_PASSWORD: z.string().default('DemoAdmin#2026'),
  SEED_READER_PASSWORD: z.string().default('Reader#2026'),
  ALERT_WEBHOOK_URL: z.string().default(''),
  BACKUP_DIR: z.string().default('./storage/backups'),
});

export type AppEnv = z.infer<typeof envSchema>;

let cached: AppEnv | null = null;

export function loadEnv(): AppEnv {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => i.path.join('.') + ': ' + i.message).join('; ');
    throw new Error('Invalid environment: ' + issues);
  }
  cached = parsed.data;
  return cached;
}

export function resetEnvCache(): void {
  cached = null;
}
