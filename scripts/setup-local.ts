import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { authArgs, ensureDir, loadEnvFile, mysqlBinary, root, run } from './_env';

function portOpen(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new (require('node:net').Socket)();
    socket.setTimeout(1200);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('timeout', () => { socket.destroy(); resolve(false); });
    socket.once('error', () => resolve(false));
    socket.connect(port, host);
  });
}

async function waitForPort(host: string, port: number, seconds: number): Promise<void> {
  for (let i = 0; i < seconds * 2; i += 1) {
    if (await portOpen(host, port)) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('Timed out waiting for ' + host + ':' + port);
}

async function ensureMysql(env: Record<string, string>): Promise<void> {
  const host = env.DB_HOST ?? '127.0.0.1';
  const port = Number(env.DB_PORT ?? 3306);
  if (!(await portOpen(host, port)) && process.platform === 'win32') {
    const dataDir = path.join(root, '.local', 'mysql-data');
    const mysqld = 'C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin\\mysqld.exe';
    if (fs.existsSync(dataDir) && fs.existsSync(mysqld)) {
      console.log('[setup] starting bundled MySQL on ' + host + ':' + port);
      ensureDir(path.join(root, '.local'));
      const child = spawn(mysqld, ['--no-defaults', '--datadir=' + dataDir, '--port=' + port, '--bind-address=127.0.0.1', '--mysqlx=0', '--log-error=' + path.join(root, '.local', 'mysql.err'), '--pid-file=' + path.join(root, '.local', 'mysql.pid')], { detached: true, stdio: 'ignore' });
      child.unref();
      await waitForPort(host, port, 25);
    }
  }
  if (!(await portOpen(host, port))) throw new Error('MySQL is not reachable at ' + host + ':' + port + '. Start it, then re-run pnpm setup:local. RUNBOOK.md has native install steps.');
}

async function main(): Promise<void> {
  const envFile = path.join(root, '.env');
  if (!fs.existsSync(envFile)) {
    fs.copyFileSync(path.join(root, '.env.example'), envFile);
    console.log('[setup] created .env from .env.example — update secrets before production.');
  }
  const env = loadEnvFile(envFile);
  for (const dir of [env.STORAGE_LOCAL_ROOT, env.STORAGE_TEMP_ROOT, env.GATEWAY_STORAGE_ROOT, env.MAIL_LOG_DIR, env.BACKUP_DIR]) {
    if (dir) ensureDir(path.isAbsolute(dir) ? dir : path.join(root, dir));
  }
  ensureDir(path.join(root, 'apps/api/uploads'));
  await ensureMysql(env);
  mysqlBinary();
  const dbName = env.DB_NAME ?? 'news_portal';
  const dbUser = env.DB_USER ?? 'newsportal';
  const dbPass = env.DB_PASSWORD ?? '';
  const rootUser = process.env.MYSQL_ROOT_USER ?? 'root';
  const rootPass = process.env.MYSQL_ROOT_PASSWORD ?? '';
  // Only provision when a root credential is configured; never fall back to an
  // interactive prompt, and never assume a passwordless root account exists.
  if (!process.env.MYSQL_ROOT_PASSWORD) {
    console.log('[setup] MYSQL_ROOT_PASSWORD not set — skipping database provisioning.');
    console.log('[setup] Create the databases once as an admin, then re-run (RUNBOOK.md → Local setup).');
  } else {
    run(mysqlBinary(), ['-h', env.DB_HOST ?? '127.0.0.1', '-P', env.DB_PORT ?? '3306', '-u', rootUser, ...(rootPass ? ['-p' + rootPass] : []), ...authArgs(env), '-e', "CREATE DATABASE IF NOT EXISTS `" + dbName + "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE DATABASE IF NOT EXISTS `" + (env.DB_TEST_NAME ?? dbName + '_test') + "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER IF NOT EXISTS '" + dbUser + "'@'%' IDENTIFIED BY '" + dbPass + "'; GRANT ALL PRIVILEGES ON `" + dbName + "`.* TO '" + dbUser + "'@'%'; GRANT ALL PRIVILEGES ON `" + (env.DB_TEST_NAME ?? dbName + '_test') + "`.* TO '" + dbUser + "'@'%'; FLUSH PRIVILEGES;"]);
  }
  run('pnpm', ['install']);
  run('pnpm', ['--filter', '@news/shared', 'build']);
  run('pnpm', ['migrate']);
  run('pnpm', ['seed']);
  console.log('\n[setup] ready. Start everything with: pnpm dev');
  console.log('[setup] platform: http://platform.localtest.me:3000   tenant: http://demo.localtest.me:3000');
}
main().catch((error) => { console.error('[setup] ' + (error instanceof Error ? error.message : String(error))); process.exit(1); });