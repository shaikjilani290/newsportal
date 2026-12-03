import * as fs from 'node:fs';
import * as path from 'node:path';
import { loadEnvFile, root, run, sql } from './_env';

const env = loadEnvFile(path.join(root, '.env'));
const dbName = env.DB_NAME ?? 'news_portal';
const testName = env.DB_TEST_NAME ?? dbName + '_test';
const confirmed = process.argv.includes('--yes') || process.env.CONFIRM_RESET === '1';
if (!confirmed) {
  console.error('[reset] This drops and recreates ' + dbName + ' and ' + testName + '.');
  console.error('[reset] Re-run with: pnpm reset -- --yes');
  process.exit(1);
}
for (const name of [dbName, testName]) {
  try { sql(env, 'DROP DATABASE IF EXISTS `' + name + '`; CREATE DATABASE `' + name + '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;'); } catch (error) { console.error('[reset] database ' + name + ': ' + (error instanceof Error ? error.message : String(error))); process.exit(1); }
}
const storage = env.STORAGE_LOCAL_ROOT ?? './storage/uploads';
const absolute = path.isAbsolute(storage) ? storage : path.join(root, storage);
try { fs.rmSync(absolute, { recursive: true, force: true }); fs.mkdirSync(absolute, { recursive: true }); } catch { /* Windows may lock an open file; harmless for a reset. */ }
run('pnpm', ['migrate']);
run('pnpm', ['seed']);
console.log('[reset] local database and upload storage rebuilt.');