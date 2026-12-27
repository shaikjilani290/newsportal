import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mobile short-news fields:
 *  - articles.short_summary_te: short swipe-card summary (falls back to summary_te)
 *  - articles.mobile_image_id: optional portrait/mobile cover media id
 *
 * Idempotent: checks information_schema before adding a column so it can be
 * applied safely to databases created before the columns existed.
 */
export class MobileExperienceFields1798000000000 implements MigrationInterface {
  name = 'MobileExperienceFields1798000000000';

  private async hasColumn(queryRunner: QueryRunner, table: string, column: string): Promise<boolean> {
    const rows = await queryRunner.query(
      'SELECT COUNT(*) AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [table, column],
    ) as Array<{ c: string | number }>;
    return Number(rows[0]?.c ?? 0) > 0;
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await this.hasColumn(queryRunner, 'articles', 'short_summary_te'))) {
      await queryRunner.query('ALTER TABLE `articles` ADD COLUMN `short_summary_te` VARCHAR(400) NULL AFTER `summary_en`');
    }
    if (!(await this.hasColumn(queryRunner, 'articles', 'mobile_image_id'))) {
      await queryRunner.query('ALTER TABLE `articles` ADD COLUMN `mobile_image_id` CHAR(36) NULL AFTER `image_id`');
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await this.hasColumn(queryRunner, 'articles', 'mobile_image_id')) {
      await queryRunner.query('ALTER TABLE `articles` DROP COLUMN `mobile_image_id`');
    }
    if (await this.hasColumn(queryRunner, 'articles', 'short_summary_te')) {
      await queryRunner.query('ALTER TABLE `articles` DROP COLUMN `short_summary_te`');
    }
  }
}
