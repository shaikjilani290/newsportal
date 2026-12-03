#!/usr/bin/env node
// Runs the cPanel storage gateway locally with PHP's built-in server.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const envPath = join(root, '.env');
const env = { ...process.env };
if (existsSync(envPath)) {
  for (const raw of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (env[key] === undefined) env[key] = value;
  }
}
const storage = env.GATEWAY_STORAGE_ROOT || './storage/gateway';
env.GATEWAY_STORAGE_ROOT = isAbsolute(storage) ? storage : join(root, storage);
env.GATEWAY_NONCE_DIR = env.GATEWAY_NONCE_DIR || join(root, '.local', 'gateway-nonces');
mkdirSync(env.GATEWAY_STORAGE_ROOT, { recursive: true });
mkdirSync(env.GATEWAY_NONCE_DIR, { recursive: true });
const port = env.GATEWAY_PORT || '8081';
const php = env.PHP_BIN || 'php';
console.log('[gateway] http://127.0.0.1:' + port + ' serving ' + env.GATEWAY_STORAGE_ROOT);
const child = spawn(php, ['-S', '127.0.0.1:' + port, '-d', 'display_errors=0', '-t', join(root, 'tools', 'storage-gateway'), join(root, 'tools', 'storage-gateway', 'router.php')], { cwd: root, env, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
