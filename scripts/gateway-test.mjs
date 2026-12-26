// Runs the PHP storage-gateway test suite (22 checks) with clear diagnostics
// when the PHP CLI is missing. Used by `pnpm gateway:test`.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const testFile = path.join(root, 'tools', 'storage-gateway', 'tests', 'gateway.test.php');

if (!existsSync(testFile)) {
  console.error('[gateway:test] Missing test suite: ' + testFile);
  process.exit(1);
}

const php = process.env.PHP_BIN || 'php';
const probe = spawnSync(php, ['--version'], { stdio: 'ignore' });
if (probe.error || probe.status !== 0) {
  console.error('[gateway:test] PHP CLI was not found (looked for "' + php + '").');
  console.error('  The storage gateway is a PHP application, so its test suite needs PHP 8.1+.');
  console.error('  Fix one of:');
  console.error('    - install PHP and add it to PATH, or');
  console.error('    - set PHP_BIN to the full path of the php executable, e.g.');
  console.error('      PHP_BIN="C:\\\\Program Files\\\\php\\\\php.exe" pnpm gateway:test');
  console.error('  Suite not run: tools/storage-gateway/tests/gateway.test.php (22 checks).');
  process.exit(1);
}

console.log('[gateway:test] using ' + php + ' (' + spawnSync(php, ['--version'], { encoding: 'utf8' }).stdout.split('\n')[0].trim() + ')');
const result = spawnSync(php, [testFile], { stdio: 'inherit', cwd: root });
if (result.error) {
  console.error('[gateway:test] failed to run PHP: ' + result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
