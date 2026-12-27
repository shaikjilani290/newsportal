// Reassigns demo article cover photos so they match the story content.
// Uses photos already fetched into storage/uploads/demo + .local/test-uploads/demo
// by photo-fetch.js. Idempotent: skips media rows/articles that are already set.
// Dev-only: touches the local demo tenant (demo) in the local MySQL.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mysql = require('C:/Users/jilan/Downloads/news-portal/node_modules/.pnpm/mysql2@3.26.0_@types+node@22.20.7/node_modules/mysql2/promise');

const ROOT = 'C:/Users/jilan/Downloads/news-portal/storage/uploads';

// article title_en -> photo slug (files cover-<slug>-<width>.webp)
const ASSIGNMENTS = [
  { titleEn: 'Digital services expand in local languages', slug: 'smartphone', alt: 'A woman using a smartphone' },
  { titleEn: 'Independent film selected for world festival', slug: 'theatre', alt: 'A cinema hall marquee at night' },
  { titleEn: 'New farmers market opens in district', slug: 'guntur', alt: 'A vegetable cart at a district market' },
  { titleEn: 'State budget prioritises education and health', slug: 'classroom', alt: 'Students in a government school classroom' },
  { titleEn: 'In pictures: the city after rain', slug: 'monsoon', alt: 'Rain over a city street' },
  { titleEn: 'Small changes at home for better health', slug: 'veggies', alt: 'A vegetable stall with fresh produce' },
];

const WIDTHS = [320, 640, 1024, 1600];

(async () => {
  const conn = await mysql.createConnection({
    host: '127.0.0.1', port: 3310, user: 'newsportal', password: 'newsportal_local',
    database: 'news_portal',
  });
  const [[tenant]] = await conn.query('SELECT id FROM tenants WHERE slug = ?', ['demo']);
  if (!tenant) throw new Error('demo tenant not found');
  const [[author]] = await conn.query('SELECT id FROM users WHERE tenant_id = ? ORDER BY created_at LIMIT 1', [tenant.id]);
  const createdBy = author ? author.id : null;

  for (const a of ASSIGNMENTS) {
    const file1600 = path.join(ROOT, 'demo', `cover-${a.slug}-1600.webp`);
    if (!fs.existsSync(file1600)) { console.log('SKIP (no file):', a.slug); continue; }
    const variants = {};
    for (const w of WIDTHS) variants[String(w)] = `demo/cover-${a.slug}-${w}.webp`;
    const size = fs.statSync(file1600).size;

    let [[media]] = await conn.query('SELECT id FROM media WHERE tenant_id = ? AND `key` = ?', [tenant.id, variants['1600']]);
    if (!media) {
      const id = crypto.randomUUID();
      await conn.query(
        'INSERT INTO media (id, tenant_id, `key`, kind, mime, size, width, height, alt, caption, credit, focal_x, focal_y, variants, original_key, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NOW(6),NOW(6))',
        [id, tenant.id, variants['1600'], 'image', 'image/webp', size, 1600, 900, a.alt, 'డెమో చిత్రం', 'Wikimedia Commons', '0.5', '0.5', JSON.stringify(variants), null, createdBy],
      );
      media = { id };
      console.log('media created:', a.slug, id.slice(0, 8));
    } else {
      console.log('media exists:', a.slug, media.id.slice(0, 8));
    }

    const [res] = await conn.query(
      'UPDATE articles SET image_id = ?, mobile_image_id = ? WHERE tenant_id = ? AND title_en = ? AND (image_id IS NULL OR image_id <> ?)',
      [media.id, media.id, tenant.id, a.titleEn, media.id],
    );
    console.log('article:', a.titleEn.slice(0, 46), '->', a.slug, `(${res.affectedRows} updated)`);
  }

  await conn.end();
  console.log('done');
})().catch((e) => { console.error(e); process.exit(1); });
