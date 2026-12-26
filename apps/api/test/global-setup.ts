import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { configureTestEnv, repoRoot } from './test-env';

const apiRoot = join(repoRoot, 'apps', 'api');
const tsxImport = join(apiRoot, 'node_modules', 'tsx', 'dist', 'loader.mjs');

function runScript(script: string): void {
  const child = spawnSync(process.execPath, ['--import', 'tsx', script], {
    cwd: apiRoot,
    env: process.env,
    stdio: 'inherit',
  });
  if (child.error) throw child.error;
  if (child.status !== 0) {
    throw new Error('Test database setup step "' + script + '" failed with exit code ' + child.status + ' (tsx loader: ' + tsxImport + ')');
  }
}

/**
 * Jest globalSetup: prepares the dedicated test database (migrate + seed) once
 * before any worker boots. Skipped with TEST_SKIP_DB_SETUP=1 when the database
 * was prepared externally (CI service or a previous run).
 */
export default async function globalSetup(): Promise<void> {
  configureTestEnv();
  if (process.env.TEST_SKIP_DB_SETUP === '1') return;
  runScript('src/database/run-migrations.ts');
  runScript('src/seed.ts');
}
