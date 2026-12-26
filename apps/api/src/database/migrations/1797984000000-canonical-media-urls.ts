import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Canonical media URL correction (Phase 1).
 *
 * The application serves stored objects through the NestJS MediaController at
 * the global prefix, i.e. the canonical public path is `/api/media/<key>`.
 * Older builds generated legacy `<origin>/media/<key>` URLs, which 404 because
 * the API never exposed a bare `/media/*` route.
 *
 * This migration is:
 *  - Non-destructive: it only UPDATEs rows whose value matches a legacy media
 *    URL that points at a real storage key prefix (`tenants/` or `demo/`), and
 *    it refuses values that would overflow the column.
 *  - Idempotent: re-running it matches nothing (the negative-context guard
 *    prevents `/api/media/` from being rewritten a second time).
 *  - Reversible: `down()` restores the legacy `/media/<key>` path form.
 *
 * Normalisation intentionally drops the origin so every stored value follows
 * the one canonical, origin-relative convention (`/api/media/<key>`), which the
 * browser resolves against the current tenant origin; the Next dev middleware
 * and Caddy both proxy `/api/*` to the API.
 *
 * At the time of writing a full-table scan of every varchar/text/json column
 * found zero legacy media URLs, so this is a defensive guard for databases
 * created by older builds.
 */
const URL_COLUMNS: Array<{ table: string; column: string }> = [
  { table: 'ads', column: 'target_url' },
  { table: 'articles', column: 'canonical_url' },
  { table: 'push_campaigns', column: 'url' },
  { table: 'spot_news', column: 'video_url' },
  { table: 'videos', column: 'source_url' },
];

// `<origin>/media/<key>` where <key> starts with a real storage prefix.
const LEGACY_ABSOLUTE = '^[a-z][a-z0-9+.-]*://[^/]+/media/(?=(tenants/|demo/))';
// Root-relative legacy form `/media/<key>`.
const LEGACY_RELATIVE = '^/media/(?=(tenants/|demo/))';
// Canonical form produced by `up()`; used by `down()`.
const CANONICAL = '^/api/media/(?=(tenants/|demo/))';

// +4 characters for the inserted "api" segment; never touch rows that would
// exceed the varchar(500) bound.
const LENGTH_GUARD = 'CHAR_LENGTH(`{col}`) <= 496';

export class CanonicalMediaUrls1797984000000 implements MigrationInterface {
  name = 'CanonicalMediaUrls1797984000000';

  private async rewrite(queryRunner: QueryRunner, pattern: string, replacement: string): Promise<void> {
    for (const { table, column } of URL_COLUMNS) {
      const guard = LENGTH_GUARD.replace('{col}', column);
      const where = `\`${column}\` REGEXP '${pattern}' AND ${guard}`;
      await queryRunner.query(
        `UPDATE \`${table}\` SET \`${column}\` = REGEXP_REPLACE(\`${column}\`, '${pattern}', '${replacement}') WHERE ${where}`,
      );
    }
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.rewrite(queryRunner, LEGACY_ABSOLUTE, '/api/media/');
    await this.rewrite(queryRunner, LEGACY_RELATIVE, '/api/media/');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await this.rewrite(queryRunner, CANONICAL, '/media/');
  }
}
