import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

// Original brand mark: a folded newspaper sheet with a Telugu-style baseline
// stroke. Drawn as vector paths so the icon stays crisp at every size.
const sheet = '#fdf7ec';
const ink = '#8f1d1d';
const accent = '#e0a32e';

function mark(size: number, padding: number): string {
  const c = size / 2;
  const w = size - padding * 2;
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">',
    '<rect width="' + size + '" height="' + size + '" rx="' + Math.round(size * 0.22) + '" fill="' + ink + '"/>',
    '<rect x="' + (c - w * 0.36) + '" y="' + (c - w * 0.42) + '" width="' + (w * 0.72) + '" height="' + (w * 0.84) + '" rx="' + (w * 0.06) + '" fill="' + sheet + '"/>',
    '<rect x="' + (c - w * 0.28) + '" y="' + (c - w * 0.32) + '" width="' + (w * 0.56) + '" height="' + (w * 0.1) + '" rx="' + (w * 0.03) + '" fill="' + ink + '"/>',
    '<rect x="' + (c - w * 0.28) + '" y="' + (c - w * 0.15) + '" width="' + (w * 0.3) + '" height="' + (w * 0.42) + '" rx="' + (w * 0.03) + '" fill="' + accent + '"/>',
    '<rect x="' + (c + w * 0.06) + '" y="' + (c - w * 0.15) + '" width="' + (w * 0.22) + '" height="' + (w * 0.023) + '" fill="' + ink + '" opacity="0.75"/>',
    '<rect x="' + (c + w * 0.06) + '" y="' + (c - w * 0.06) + '" width="' + (w * 0.22) + '" height="' + (w * 0.023) + '" fill="' + ink + '" opacity="0.75"/>',
    '<rect x="' + (c + w * 0.06) + '" y="' + (c + w * 0.03) + '" width="' + (w * 0.16) + '" height="' + (w * 0.023) + '" fill="' + ink + '" opacity="0.75"/>',
    '<rect x="' + (c - w * 0.28) + '" y="' + (c + w * 0.36) + '" width="' + (w * 0.56) + '" height="' + (w * 0.04) + '" rx="' + (w * 0.02) + '" fill="' + ink + '" opacity="0.85"/>',
    '</svg>',
  ].join('');
}

function maskable(size: number): string {
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '"><rect width="' + size + '" height="' + size + '" fill="' + ink + '"/><g transform="translate(' + size * 0.2 + ',' + size * 0.2 + ') scale(0.6)">' + mark(size, 0).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '') + '</g></svg>';
}

async function main(): Promise<void> {
const outDir = join(import.meta.dirname, '..', 'apps', 'web', 'public', 'icons');
mkdirSync(outDir, { recursive: true });
const jobs: Array<[string, string]> = [
  ['icon-192.png', mark(192, 18)],
  ['icon-512.png', mark(512, 48)],
  ['maskable-512.png', maskable(512)],
  ['apple-touch-icon.png', mark(180, 16)],
  ['favicon-32.png', mark(32, 3)],
];
for (const [name, svg] of jobs) {
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(join(outDir, name));
  console.log('[icons] wrote ' + name);
}
console.log('[icons] done');
}
main().catch((error) => { console.error('[icons] ' + (error instanceof Error ? error.message : String(error))); process.exit(1); });