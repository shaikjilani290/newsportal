import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawnSync, type SpawnSyncOptions } from 'node:child_process';

export const root = path.resolve(import.meta.dirname, '..');

export function loadEnvFile(file = path.join(root, '.env')): Record<string, string> {
  const values: Record<string, string> = {};
  if (!fs.existsSync(file)) return values;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    values[key] = value;
  }
  return values;
}

export function run(command: string, args: string[], options: SpawnSyncOptions = {}): void {
  const result = spawnSync(command, args, { stdio: 'inherit', cwd: root, shell: process.platform === 'win32', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(command + ' ' + args.join(' ') + ' failed with exit code ' + result.status);
}

export function mysqlBinary(): string {
  if (process.env.MYSQL_BIN) return process.env.MYSQL_BIN;
  const candidates = process.platform === 'win32'
    ? ['C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin\\mysql.exe', 'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysql.exe', 'mysql.exe']
    : ['mysql'];
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ['--version'], { stdio: 'ignore', shell: process.platform === 'win32' });
    if (!probe.error && probe.status === 0) return candidate;
  }
  throw new Error('mysql client not found. Set MYSQL_BIN or install the MySQL client.');
}

/** Loopback hosts only: safe to fetch the server RSA key automatically (see RUNBOOK). */
export function isLoopback(host: string): boolean {
  return host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
}

/**
 * Extra mysql client flags for connections that may hit a freshly restarted
 * MySQL 8 (caching_sha2_password full authentication needs the server RSA key
 * on a plain connection). Only added for loopback hosts so remote database
 * hosts keep the secure default (TLS required instead).
 */
export function authArgs(env: Record<string, string>): string[] {
  const host = env.DB_HOST ?? '127.0.0.1';
  return isLoopback(host) ? ['--get-server-public-key'] : [];
}

export function sql(env: Record<string, string>, statement: string, database?: string): void {
  const args = ['-h', env.DB_HOST ?? '127.0.0.1', '-P', env.DB_PORT ?? '3306', '-u', env.DB_USER ?? 'root', '-p' + (env.DB_PASSWORD ?? ''), '--default-character-set=utf8mb4', ...authArgs(env)];
  if (database) args.push(database);
  args.push('-e', statement);
  run(mysqlBinary(), args);
}

export function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}
