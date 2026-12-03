#!/usr/bin/env node
// Packages tools/storage-gateway for upload to a cPanel account.
import AdmZip from 'adm-zip';
import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const source = join(root, 'tools', 'storage-gateway');
const outDir = join(root, 'dist');
const outFile = join(outDir, 'storage-gateway.zip');
const stageRoot = join(root, '.local', 'gateway-package');
const stage = join(stageRoot, 'storage-gateway');
if (!existsSync(join(source, 'index.php'))) throw new Error('tools/storage-gateway/index.php is missing');
rmSync(stageRoot, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
mkdirSync(outDir, { recursive: true });
for (const name of ['index.php', 'router.php', '.htaccess', 'README.md']) {
  const from = join(source, name);
  if (existsSync(from) && statSync(from).isFile()) copyFileSync(from, join(stage, name));
}
mkdirSync(join(stage, 'config'), { recursive: true });
mkdirSync(join(stage, 'storage', 'private'), { recursive: true });
for (const from of [join(source, 'config.example.php'), join(source, 'config', '.htaccess')]) {
  if (existsSync(from)) copyFileSync(from, join(stage, 'config', from.endsWith('.php') ? 'config.example.php' : '.htaccess'));
}
if (existsSync(join(source, 'storage', '.htaccess'))) copyFileSync(join(source, 'storage', '.htaccess'), join(stage, 'storage', '.htaccess'));
const zip = new AdmZip();
zip.addLocalFolder(stage, 'storage-gateway');
zip.writeZip(outFile);
console.log('[package] wrote ' + outFile);
console.log('[package] upload it, then create config/config.php from config.example.php per RUNBOOK.md.');