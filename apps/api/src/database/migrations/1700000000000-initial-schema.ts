import { MigrationInterface, QueryRunner } from 'typeorm';
import * as fs from 'node:fs';
import * as path from 'node:path';

export class InitialSchema1700000000000 implements MigrationInterface {
  name = 'InitialSchema1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const file = path.join(__dirname, '001-initial-schema.sql');
    const sql = fs.readFileSync(file, 'utf8');
    for (const statement of sql.split(/;\s*(?:\r?\n|$)/)) {
      const trimmed = statement.trim();
      if (trimmed.length > 0) await queryRunner.query(trimmed);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const tables = [
      'impersonation_tokens','article_views','horoscopes','cartoons','podcasts','web_stories','videos','galleries','feature_flags',
      'platform_settings','jobs','audit_logs','redirects','push_deliveries','push_campaigns',
      'push_subscriptions','invoices','payments','tenant_subscriptions','reader_subscriptions',
      'epaper_clips','epaper_pages','epaper_editions','ad_events','ads','newsletter_subscribers',
      'reading_history','bookmarks','tips','comments','spot_news','pages','homepage_blocks','menus',
      'article_revisions','article_tags','articles','media','tags','districts','categories',
      'otp_codes','refresh_tokens','users','domains','tenants','plans',
    ];
    // Table names come from the fixed list above; MySQL identifiers use backticks.
    for (const table of tables) await queryRunner.query(`DROP TABLE IF EXISTS \`${table}\``);
  }
}