import { config } from 'dotenv';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const repoRoot = join(__dirname, '..', '..', '..');

function resolvePath(value: string | undefined, fallback: string): string {
  const candidate = value && value.trim() ? value.trim() : fallback;
  return candidate;
}

/**
 * Configures process.env for an isolated automated-test run:
 *  - loads .env.test when present (otherwise the developer .env),
 *  - forces NODE_ENV=test and a dedicated *_test database,
 *  - redirects every stored artifact (uploads, tmp, mail, backups) to .local/test-*.
 *
 * dotenv never overrides variables already set in the shell, so an explicit
 * `DB_TEST_NAME=... pnpm test` still wins. Shared by the Jest global setup and
 * the per-worker setup file so both agree on the same target database.
 */
export function configureTestEnv(): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run the test suite with NODE_ENV=production');
  }

  const testEnvFile = process.env.TEST_ENV_FILE ?? join(repoRoot, '.env.test');
  config({ path: existsSync(testEnvFile) ? testEnvFile : join(repoRoot, '.env') });

  const isTestName = (name: string) => /(?:^|[_-])test(?:$|[_-])/i.test(name);
  // Jest globalSetup runs once in the parent process and again in each worker;
  // when the worker inherits DB_NAME=<test db> with DB_TEST_NAME equal to it,
  // the environment is already configured and the dev-name comparison below
  // would wrongly treat the test database as the development database.
  const alreadyConfigured =
    process.env.NODE_ENV === 'test' &&
    !!process.env.DB_NAME &&
    process.env.DB_NAME === process.env.DB_TEST_NAME &&
    isTestName(process.env.DB_NAME);
  let configuredTestName: string;
  if (alreadyConfigured) {
    configuredTestName = process.env.DB_NAME as string;
  } else {
    const configuredDevName = process.env.DB_NAME ?? 'news_portal';
    configuredTestName = process.env.DB_TEST_NAME ?? configuredDevName + '_test';
    if (!isTestName(configuredTestName)) {
      throw new Error('DB_TEST_NAME must be a dedicated test database (for example news_portal_test), got "' + configuredTestName + '"');
    }
    if (configuredTestName === configuredDevName) {
      throw new Error('DB_TEST_NAME must differ from DB_NAME; refusing to run tests against the development database');
    }
  }

  process.env.NODE_ENV = 'test';
  process.env.DB_NAME = configuredTestName;
  process.env.DB_TEST_NAME = configuredTestName;
  process.env.DB_LOGGING = 'false';
  process.env.LOG_LEVEL = 'error';

  process.env.STORAGE_LOCAL_ROOT = resolvePath(process.env.TEST_STORAGE_LOCAL_ROOT, './.local/test-uploads');
  process.env.STORAGE_TEMP_ROOT = resolvePath(process.env.TEST_STORAGE_TEMP_ROOT, './.local/test-tmp');
  process.env.MAIL_LOG_DIR = resolvePath(process.env.TEST_MAIL_LOG_DIR, './.local/test-mail');
  process.env.GATEWAY_STORAGE_ROOT = resolvePath(process.env.TEST_GATEWAY_STORAGE_ROOT, './.local/test-gateway');
  process.env.BACKUP_DIR = resolvePath(process.env.TEST_BACKUP_DIR, './.local/test-backups');
  process.env.UPLOAD_TMP_DIR = process.env.STORAGE_TEMP_ROOT;
}
