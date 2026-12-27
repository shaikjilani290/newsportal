// Seeds the local demo tenant with the below-fold homepage demo dataset.
// - inserts missing categories (technology, lifestyle, local, editorial)
// - recategorises 4 legacy seed articles that fell back to politics
// - upserts Media rows for every photo slug used by the dataset
// - inserts articles idempotently (matched by tenant + title_en)
// Dev-only: touches the local demo tenant in the local MySQL. No production data.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mysql = require('C:/Users/jilan/Downloads/news-portal/node_modules/.pnpm/mysql2@3.26.0_@types+node@22.20.7/node_modules/mysql2/promise');
const ARTICLES = require('./demo-articles.js');

const ROOT = 'C:/Users/jilan/Downloads/news-portal';
const UPLOADS = [
  path.join(ROOT, 'storage', 'uploads'),
  path.join(ROOT, '.local', 'test-uploads'),
];
const WIDTHS = [320, 640, 1024, 1600];

const EXTRA_CATEGORIES = [
  { slug: 'technology', te: 'టెక్నాలజీ', en: 'Technology', color: '#2563eb', sortOrder: 15 },
  { slug: 'lifestyle', te: 'జీవనశైలి', en: 'Lifestyle', color: '#ea580c', sortOrder: 16 },
  { slug: 'local', te: 'స్థానికం', en: 'Local', color: '#15803d', sortOrder: 17 },
  { slug: 'editorial', te: 'సంపాదకీయం', en: 'Editorial', color: '#44403c', sortOrder: 18 },
];

// legacy seed articles that were created with categories that did not exist yet
const RECATEGORIZE = [
  { titleEn: 'Digital services expand in local languages', cat: 'technology' },
  { titleEn: 'Small changes at home for better health', cat: 'lifestyle' },
  { titleEn: 'New farmers market opens in district', cat: 'local' },
  { titleEn: 'Editorial: the power of local news', cat: 'editorial' },
];

const slugify = (s) =>
  String(s).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);

const uuid = () => crypto.randomUUID();

(async () => {
  const conn = await mysql.createConnection({
    host: '127.0.0.1', port: 3310, user: 'newsportal', password: 'newsportal_local',
    database: 'news_portal', dateStrings: false,
  });

  const [[tenant]] = await conn.query('SELECT id FROM tenants WHERE slug = ?', ['demo']);
  if (!tenant) throw new Error('demo tenant not found');
  const [[author]] = await conn.query('SELECT id FROM users WHERE tenant_id = ? ORDER BY created_at LIMIT 1', [tenant.id]);
  const authorId = author ? author.id : null;

  // 1. categories -----------------------------------------------------------
  const categoryIds = new Map();
  {
    const [rows] = await conn.query('SELECT id, slug FROM categories WHERE tenant_id = ?', [tenant.id]);
    for (const r of rows) categoryIds.set(r.slug, r.id);
    for (const c of EXTRA_CATEGORIES) {
      if (categoryIds.has(c.slug)) continue;
      const id = uuid();
      await conn.query(
        'INSERT INTO categories (id, tenant_id, slug, name_te, name_en, description_te, color, sort_order, is_active, show_in_menu, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,NOW(6),NOW(6))',
        [id, tenant.id, c.slug, c.te, c.en, null, c.color, c.sortOrder, 1, 0],
      );
      categoryIds.set(c.slug, id);
      console.log('category created:', c.slug);
    }
  }

  // 2. recategorise legacy articles ----------------------------------------
  for (const r of RECATEGORIZE) {
    const catId = categoryIds.get(r.cat);
    if (!catId) continue;
    const [res] = await conn.query(
      'UPDATE articles SET category_id = ? WHERE tenant_id = ? AND title_en = ? AND (category_id IS NULL OR category_id <> ?)',
      [catId, tenant.id, r.titleEn, catId],
    );
    if (res.affectedRows) console.log('recategorised:', r.titleEn, '->', r.cat);
  }

  // 3. districts ------------------------------------------------------------
  const districtIds = new Map();
  {
    const [rows] = await conn.query('SELECT id, name FROM districts');
    for (const r of rows) districtIds.set(r.name, r.id);
  }

  // 4. media rows -----------------------------------------------------------
  const mediaIds = new Map(); // photo slug -> media id
  {
    const uniqueSlugs = [...new Set(ARTICLES.map((a) => a.ph))];
    const [existing] = await conn.query('SELECT id, `key` FROM media WHERE tenant_id = ?', [tenant.id]);
    const byKey = new Map(existing.map((m) => [m.key, m.id]));
    for (const slug of uniqueSlugs) {
      const key1600 = `demo/cover-${slug}-1600.webp`;
      let file = path.join(UPLOADS[0], key1600);
      if (!fs.existsSync(file)) {
        const alt = path.join(UPLOADS[1], key1600);
        if (fs.existsSync(alt)) {
          fs.mkdirSync(path.dirname(file), { recursive: true });
          for (const w of WIDTHS) {
            const src = path.join(UPLOADS[1], `demo/cover-${slug}-${w}.webp`);
            if (fs.existsSync(src)) fs.copyFileSync(src, path.join(UPLOADS[0], `demo/cover-${slug}-${w}.webp`));
          }
        } else {
          console.log('WARN missing photo file:', slug);
          continue;
        }
      }
      let mediaId = byKey.get(key1600);
      if (!mediaId) {
        mediaId = uuid();
        const variants = {};
        for (const w of WIDTHS) variants[String(w)] = `demo/cover-${slug}-${w}.webp`;
        await conn.query(
          'INSERT INTO media (id, tenant_id, `key`, kind, mime, size, width, height, alt, caption, credit, focal_x, focal_y, variants, original_key, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NOW(6),NOW(6))',
          [mediaId, tenant.id, key1600, 'image', 'image/webp', fs.statSync(file).size, 1600, 900,
            slug + ' demo photo', 'డెమో చిత్రం', 'Wikimedia Commons', '0.5', '0.5',
            JSON.stringify(variants), null, authorId],
        );
        console.log('media created:', slug);
      }
      mediaIds.set(slug, mediaId);
    }
  }

  // 5. articles -------------------------------------------------------------
  let created = 0;
  let skipped = 0;
  const usedSlugs = new Set(
    (await conn.query('SELECT slug FROM articles WHERE tenant_id = ?', [tenant.id]))[0].map((r) => r.slug),
  );
  for (const a of ARTICLES) {
    const [[dup]] = await conn.query('SELECT id FROM articles WHERE tenant_id = ? AND title_en = ? LIMIT 1', [tenant.id, a.tEn]);
    if (dup) { skipped += 1; continue; }

    const catId = categoryIds.get(a.cat);
    if (!catId) { console.log('SKIP unknown category:', a.cat, a.tEn); continue; }

    let slug = slugify(a.tEn);
    while (usedSlugs.has(slug)) slug = slugify(a.tEn) + '-' + crypto.randomBytes(2).toString('hex');
    usedSlugs.add(slug);

    const mediaId = mediaIds.get(a.ph) ?? null;
    const published = new Date(Date.now() - a.h * 3600 * 1000);
    const words = String(a.bTe[0] || '').split(/\s+/).length + String(a.bEn || '').split(/\s+/).length;
    const reading = Math.max(1, Math.round(words / 120));

    await conn.query(
      `INSERT INTO articles (
        id, tenant_id, title_te, title_en, slug, summary_te, summary_en, short_summary_te,
        body_te, body_en, category_id, district_id, author_id, image_id, mobile_image_id,
        image_caption, image_credit, status, is_breaking, send_push, published_at, scheduled_at,
        seo_title, seo_description, canonical_url, allow_comments, is_premium, views,
        reading_minutes, source, created_by, updated_by, revision, created_at, updated_at
      ) VALUES (${Array(33).fill('?').join(',')},NOW(6),NOW(6))`,
      [
        uuid(), tenant.id, a.tE, a.tEn, slug, a.sTe, a.sEn, a.sTe,
        a.bTe.join('\n\n'), a.bEn, catId,
        a.d ? districtIds.get(a.d) ?? null : null,
        authorId, mediaId, mediaId,
        'డెమో చిత్రం', mediaId ? 'Wikimedia Commons' : null,
        'published', a.br ? 1 : 0, 0, published, null,
        a.tE, String(a.sTe || '').slice(0, 180), null,
        1, 0, a.v || 0,
        reading, 'డెమో వార్త', authorId, authorId, 1,
      ],
    );
    created += 1;
  }

  const [[counts]] = await conn.query(
    `SELECT COUNT(*) total,
            SUM(status = 'published') published,
            SUM(image_id IS NOT NULL) withImage,
            SUM(district_id IS NOT NULL) withDistrict
     FROM articles WHERE tenant_id = ?`,
    [tenant.id],
  );
  const [byCat] = await conn.query(
    `SELECT c.slug, COUNT(*) n FROM articles a JOIN categories c ON c.id = a.category_id
     WHERE a.tenant_id = ? AND a.status = 'published' GROUP BY c.slug ORDER BY n DESC`,
    [tenant.id],
  );
  console.log(`\ncreated: ${created}, skipped (already present): ${skipped}`);
  console.log('totals:', JSON.stringify(counts));
  console.log('byCat:', byCat.map((r) => `${r.slug}:${r.n}`).join(', '));

  await conn.end();
})().catch((e) => { console.error(e); process.exit(1); });
