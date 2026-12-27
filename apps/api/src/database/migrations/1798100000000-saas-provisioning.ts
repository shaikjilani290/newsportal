import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SaaS provisioning, subscription billing, domain/SSL lifecycle and
 * independent language settings.
 *
 * Idempotent: every column and index is checked in information_schema before
 * it is added, so the migration is safe on databases created at any point.
 */
export class SaasProvisioning1798100000000 implements MigrationInterface {
  name = 'SaasProvisioning1798100000000';

  private async hasColumn(queryRunner: QueryRunner, table: string, column: string): Promise<boolean> {
    const rows = (await queryRunner.query(
      'SELECT COUNT(*) AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      [table, column],
    )) as Array<{ c: string | number }>;
    return Number(rows[0]?.c ?? 0) > 0;
  }

  private async hasTable(queryRunner: QueryRunner, table: string): Promise<boolean> {
    const rows = (await queryRunner.query(
      'SELECT COUNT(*) AS c FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
      [table],
    )) as Array<{ c: string | number }>;
    return Number(rows[0]?.c ?? 0) > 0;
  }

  private async hasIndex(queryRunner: QueryRunner, table: string, index: string): Promise<boolean> {
    const rows = (await queryRunner.query(
      'SELECT COUNT(*) AS c FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?',
      [table, index],
    )) as Array<{ c: string | number }>;
    return Number(rows[0]?.c ?? 0) > 0;
  }

  private async addColumn(queryRunner: QueryRunner, table: string, column: string, definition: string): Promise<void> {
    if (!(await this.hasColumn(queryRunner, table, column))) {
      await queryRunner.query('ALTER TABLE `' + table + '` ADD COLUMN `' + column + '` ' + definition);
    }
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Platforms plans: yearly billing, features and add-on pricing.
    await this.addColumn(queryRunner, 'plans', 'description', 'VARCHAR(500) NULL');
    await this.addColumn(queryRunner, 'plans', 'price_yearly', 'INT NOT NULL DEFAULT 0');
    await this.addColumn(queryRunner, 'plans', 'includes_domain', 'TINYINT(1) NOT NULL DEFAULT 0');
    await this.addColumn(queryRunner, 'plans', 'features', 'JSON NULL');
    await this.addColumn(queryRunner, 'plans', 'grace_days', 'INT NOT NULL DEFAULT 7');
    await this.addColumn(queryRunner, 'plans', 'extra_storage_price', 'INT NOT NULL DEFAULT 0');
    await this.addColumn(queryRunner, 'plans', 'domain_registration_price', 'INT NOT NULL DEFAULT 0');
    await this.addColumn(queryRunner, 'plans', 'domain_renewal_price', 'INT NOT NULL DEFAULT 0');
    await this.addColumn(queryRunner, 'plans', 'currency', "VARCHAR(3) NOT NULL DEFAULT 'INR'");

    // Tenant language independence, onboarding and business details.
    await this.addColumn(queryRunner, 'tenants', 'plan_interval', "VARCHAR(20) NOT NULL DEFAULT 'monthly'");
    await this.addColumn(queryRunner, 'tenants', 'public_language', "VARCHAR(10) NOT NULL DEFAULT 'te'");
    await this.addColumn(queryRunner, 'tenants', 'dashboard_language', "VARCHAR(10) NOT NULL DEFAULT 'en'");
    await this.addColumn(queryRunner, 'tenants', 'content_language', "VARCHAR(10) NOT NULL DEFAULT 'te'");
    await this.addColumn(queryRunner, 'tenants', 'extra_storage_gb', 'INT NOT NULL DEFAULT 0');
    await this.addColumn(queryRunner, 'tenants', 'business', 'JSON NULL');
    await this.addColumn(queryRunner, 'tenants', 'onboarding_step', 'INT NOT NULL DEFAULT 0');
    await this.addColumn(queryRunner, 'tenants', 'onboarding_completed', 'TINYINT(1) NOT NULL DEFAULT 0');

    // Domain lifecycle, SSL and alias fields.
    await this.addColumn(queryRunner, 'domains', 'kind', "VARCHAR(20) NOT NULL DEFAULT 'custom'");
    await this.addColumn(queryRunner, 'domains', 'provider', "VARCHAR(20) NOT NULL DEFAULT 'caddy'");
    await this.addColumn(queryRunner, 'domains', 'verification_method', "VARCHAR(20) NOT NULL DEFAULT 'txt'");
    await this.addColumn(queryRunner, 'domains', 'ssl_status', "VARCHAR(30) NOT NULL DEFAULT 'none'");
    await this.addColumn(queryRunner, 'domains', 'dns_last_verified_at', 'DATETIME NULL');
    await this.addColumn(queryRunner, 'domains', 'dns_records', 'JSON NULL');
    await this.addColumn(queryRunner, 'domains', 'ssl_expires_at', 'DATETIME NULL');
    await this.addColumn(queryRunner, 'domains', 'ssl_renewed_at', 'DATETIME NULL');
    await this.addColumn(queryRunner, 'domains', 'expires_at', 'DATETIME NULL');
    await this.addColumn(queryRunner, 'domains', 'renewed_at', 'DATETIME NULL');
    await this.addColumn(queryRunner, 'domains', 'auto_renew', 'TINYINT(1) NOT NULL DEFAULT 1');
    await this.addColumn(queryRunner, 'domains', 'activated_at', 'DATETIME NULL');
    await this.addColumn(queryRunner, 'domains', 'suspended_at', 'DATETIME NULL');
    await this.addColumn(queryRunner, 'domains', 'suspension_reason', 'VARCHAR(500) NULL');
    await this.addColumn(queryRunner, 'domains', 'provision_attempts', 'INT NOT NULL DEFAULT 0');
    await this.addColumn(queryRunner, 'domains', 'last_error', 'TEXT NULL');
    if (!(await this.hasIndex(queryRunner, 'domains', 'idx_domains_kind'))) {
      await queryRunner.query('CREATE INDEX `idx_domains_kind` ON `domains` (`kind`)');
    }

    // Subscription lifecycle.
    await this.addColumn(queryRunner, 'tenant_subscriptions', 'interval', "VARCHAR(20) NOT NULL DEFAULT 'monthly'");
    await this.addColumn(queryRunner, 'tenant_subscriptions', 'coupon_code', 'VARCHAR(40) NULL');
    await this.addColumn(queryRunner, 'tenant_subscriptions', 'discount_amount', 'INT NOT NULL DEFAULT 0');
    await this.addColumn(queryRunner, 'tenant_subscriptions', 'auto_renew', 'TINYINT(1) NOT NULL DEFAULT 1');
    await this.addColumn(queryRunner, 'tenant_subscriptions', 'suspended_at', 'DATETIME NULL');
    await this.addColumn(queryRunner, 'tenant_subscriptions', 'cancelled_at', 'DATETIME NULL');

    // Article content language is independent from the dashboard language.
    await this.addColumn(queryRunner, 'articles', 'content_language', "VARCHAR(10) NOT NULL DEFAULT 'te'");

    if (!(await this.hasTable(queryRunner, 'domain_provisioning_logs'))) {
      await queryRunner.query(
        'CREATE TABLE `domain_provisioning_logs` (' +
        '`id` CHAR(36) NOT NULL PRIMARY KEY,' +
        "`tenant_id` CHAR(36) NOT NULL," +
        '`domain_id` CHAR(36) NULL,' +
        '`action` VARCHAR(60) NOT NULL,' +
        '`status` VARCHAR(20) NOT NULL,' +
        '`message` VARCHAR(1000) NULL,' +
        '`detail` JSON NULL,' +
        '`actor_id` CHAR(36) NULL,' +
        '`created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),' +
        '`updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),' +
        'INDEX `idx_dpl_tenant` (`tenant_id`),' +
        'INDEX `idx_dpl_domain` (`domain_id`),' +
        'INDEX `idx_dpl_status` (`status`)' +
        ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
      );
    }

    if (!(await this.hasTable(queryRunner, 'domain_renewals'))) {
      await queryRunner.query(
        'CREATE TABLE `domain_renewals` (' +
        '`id` CHAR(36) NOT NULL PRIMARY KEY,' +
        '`tenant_id` CHAR(36) NOT NULL,' +
        '`domain_id` CHAR(36) NOT NULL,' +
        '`years` INT NOT NULL DEFAULT 1,' +
        '`amount` INT NOT NULL DEFAULT 0,' +
        '`invoice_id` CHAR(36) NULL,' +
        '`expires_at` DATETIME NOT NULL,' +
        '`notes` VARCHAR(300) NULL,' +
        '`created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),' +
        '`updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),' +
        'INDEX `idx_dr_tenant` (`tenant_id`),' +
        'INDEX `idx_dr_domain` (`domain_id`)' +
        ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
      );
    }

    if (!(await this.hasTable(queryRunner, 'platform_invoices'))) {
      await queryRunner.query(
        'CREATE TABLE `platform_invoices` (' +
        '`id` CHAR(36) NOT NULL PRIMARY KEY,' +
        '`tenant_id` CHAR(36) NOT NULL,' +
        '`subscription_id` CHAR(36) NULL,' +
        '`number` VARCHAR(50) NOT NULL UNIQUE,' +
        "`interval` VARCHAR(20) NOT NULL DEFAULT 'monthly'," +
        "`status` VARCHAR(20) NOT NULL DEFAULT 'issued'," +
        '`amount` INT NOT NULL DEFAULT 0,' +
        '`discount_amount` INT NOT NULL DEFAULT 0,' +
        '`gst_amount` INT NOT NULL DEFAULT 0,' +
        '`total_amount` INT NOT NULL DEFAULT 0,' +
        "`currency` VARCHAR(3) NOT NULL DEFAULT 'INR'," +
        '`period_start` DATETIME NOT NULL,' +
        '`period_end` DATETIME NOT NULL,' +
        '`due_at` DATETIME NULL,' +
        '`paid_at` DATETIME NULL,' +
        '`line_items` JSON NULL,' +
        '`notes` VARCHAR(500) NULL,' +
        '`created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),' +
        '`updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),' +
        'INDEX `idx_pi_tenant` (`tenant_id`),' +
        'INDEX `idx_pi_status` (`status`)' +
        ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
      );
    }

    if (!(await this.hasTable(queryRunner, 'platform_payments'))) {
      await queryRunner.query(
        'CREATE TABLE `platform_payments` (' +
        '`id` CHAR(36) NOT NULL PRIMARY KEY,' +
        '`tenant_id` CHAR(36) NOT NULL,' +
        '`invoice_id` CHAR(36) NULL,' +
        '`subscription_id` CHAR(36) NULL,' +
        "`provider` VARCHAR(30) NOT NULL DEFAULT 'manual'," +
        '`provider_payment_id` VARCHAR(120) NULL,' +
        '`idempotency_key` VARCHAR(120) NOT NULL UNIQUE,' +
        '`amount` INT NOT NULL DEFAULT 0,' +
        "`currency` VARCHAR(3) NOT NULL DEFAULT 'INR'," +
        "`status` VARCHAR(30) NOT NULL DEFAULT 'captured'," +
        '`metadata` JSON NULL,' +
        '`created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),' +
        '`updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),' +
        'INDEX `idx_pp_tenant` (`tenant_id`),' +
        'INDEX `idx_pp_invoice` (`invoice_id`)' +
        ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
      );
    }

    if (!(await this.hasTable(queryRunner, 'coupons'))) {
      await queryRunner.query(
        'CREATE TABLE `coupons` (' +
        '`id` CHAR(36) NOT NULL PRIMARY KEY,' +
        '`code` VARCHAR(40) NOT NULL UNIQUE,' +
        '`description` VARCHAR(200) NULL,' +
        '`percent_off` INT NOT NULL DEFAULT 0,' +
        '`amount_off` INT NOT NULL DEFAULT 0,' +
        '`applies_to_plan` VARCHAR(30) NULL,' +
        '`max_redemptions` INT NULL,' +
        '`redeemed` INT NOT NULL DEFAULT 0,' +
        '`starts_at` DATETIME NULL,' +
        '`expires_at` DATETIME NULL,' +
        '`is_active` TINYINT(1) NOT NULL DEFAULT 1,' +
        '`created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),' +
        '`updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)' +
        ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
      );
    }

    if (!(await this.hasTable(queryRunner, 'platform_notifications'))) {
      await queryRunner.query(
        'CREATE TABLE `platform_notifications` (' +
        '`id` CHAR(36) NOT NULL PRIMARY KEY,' +
        '`type` VARCHAR(60) NOT NULL,' +
        '`title` VARCHAR(200) NOT NULL,' +
        '`message` VARCHAR(1000) NOT NULL,' +
        "`severity` VARCHAR(20) NOT NULL DEFAULT 'info'," +
        '`tenant_id` CHAR(36) NULL,' +
        '`read_at` DATETIME NULL,' +
        '`metadata` JSON NULL,' +
        '`created_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),' +
        '`updated_at` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),' +
        'INDEX `idx_pn_tenant` (`tenant_id`),' +
        'INDEX `idx_pn_read` (`read_at`)' +
        ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci',
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['platform_notifications', 'coupons', 'platform_payments', 'platform_invoices', 'domain_renewals', 'domain_provisioning_logs']) {
      if (await this.hasTable(queryRunner, table)) await queryRunner.query('DROP TABLE `' + table + '`');
    }
    const columns: Array<[string, string]> = [
      ['articles', 'content_language'],
      ['tenant_subscriptions', 'interval'], ['tenant_subscriptions', 'coupon_code'], ['tenant_subscriptions', 'discount_amount'],
      ['tenant_subscriptions', 'auto_renew'], ['tenant_subscriptions', 'suspended_at'], ['tenant_subscriptions', 'cancelled_at'],
      ['domains', 'kind'], ['domains', 'provider'], ['domains', 'verification_method'], ['domains', 'ssl_status'],
      ['domains', 'dns_last_verified_at'], ['domains', 'dns_records'], ['domains', 'ssl_expires_at'], ['domains', 'ssl_renewed_at'],
      ['domains', 'expires_at'], ['domains', 'renewed_at'], ['domains', 'auto_renew'], ['domains', 'activated_at'],
      ['domains', 'suspended_at'], ['domains', 'suspension_reason'], ['domains', 'provision_attempts'], ['domains', 'last_error'],
      ['tenants', 'plan_interval'], ['tenants', 'public_language'], ['tenants', 'dashboard_language'], ['tenants', 'content_language'],
      ['tenants', 'extra_storage_gb'], ['tenants', 'business'], ['tenants', 'onboarding_step'], ['tenants', 'onboarding_completed'],
      ['plans', 'description'], ['plans', 'price_yearly'], ['plans', 'includes_domain'], ['plans', 'features'], ['plans', 'grace_days'],
      ['plans', 'extra_storage_price'], ['plans', 'domain_registration_price'], ['plans', 'domain_renewal_price'], ['plans', 'currency'],
    ];
    for (const [table, column] of columns) {
      if (await this.hasColumn(queryRunner, table, column)) {
        await queryRunner.query('ALTER TABLE `' + table + '` DROP COLUMN `' + column + '`');
      }
    }
  }
}
