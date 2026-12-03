import { config as loadEnv } from 'dotenv';
import * as path from 'node:path';
import { resolveFromRepo } from './paths';

loadEnv({ path: resolveFromRepo('.env'), quiet: true });

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error('Missing required environment variable: ' + name);
  return value;
}

export const workerConfig = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  db: {
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? 'newsportal',
    password: required('DB_PASSWORD', 'newsportal_local'),
    database: process.env.DB_NAME ?? 'news_portal',
    poolSize: Number(process.env.WORKER_DB_POOL ?? 5),
  },
  storageDriver: (process.env.STORAGE_DRIVER ?? 'local') as 'local' | 'gateway',
  storageLocalRoot: resolveFromRepo(process.env.STORAGE_LOCAL_ROOT ?? './.local/storage'),
  storagePublicBase: (process.env.STORAGE_PUBLIC_BASE_URL ?? 'http://127.0.0.1:4000/media').replace(/\/$/, ''),
  gatewayUrl: (process.env.GATEWAY_URL ?? 'http://127.0.0.1:8081').replace(/\/$/, ''),
  gatewayPublicUrl: (process.env.GATEWAY_PUBLIC_URL ?? 'http://127.0.0.1:8081/public').replace(/\/$/, ''),
  gatewaySecret: process.env.GATEWAY_SECRET ?? 'dev-gateway-secret-change-me',
  gatewayTimeoutMs: Number(process.env.GATEWAY_TIMEOUT_MS ?? 30000),
  pollIntervalMs: Number(process.env.WORKER_POLL_MS ?? 2000),
  stuckJobMinutes: Number(process.env.WORKER_STUCK_MINUTES ?? 20),
  concurrency: Number(process.env.WORKER_CONCURRENCY ?? 2),
  revalidateUrl: process.env.WEB_REVALIDATE_URL ?? '',
  revalidateSecret: process.env.REVALIDATE_SECRET ?? '',
  vapidSubject: process.env.VAPID_SUBJECT ?? 'mailto:ops@newsportal.local',
  invoiceGstPercent: Number(process.env.INVOICE_GST_PERCENT ?? 18),
  invoiceSeller: {
    name: process.env.INVOICE_SELLER_NAME ?? 'News Portal Platform',
    address: process.env.INVOICE_SELLER_ADDRESS ?? 'Hyderabad, Telangana, India',
    gstin: process.env.INVOICE_SELLER_GSTIN ?? '36ABCDE1234F1Z5',
  },
  workerId: (process.env.HOSTNAME ?? 'local') + ':' + process.pid,
  paths: { tmp: path.join(resolveFromRepo('.local/worker-tmp')) },
};
