import {
  Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn, DeleteDateColumn, Index,
} from 'typeorm';

const bigintTransformer = {
  to: (value: number) => value,
  from: (value: string | number) => Number(value ?? 0),
};

export abstract class AppBaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @CreateDateColumn({ type: 'datetime', precision: 6 })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'datetime', precision: 6 })
  updatedAt!: Date;
}

export abstract class TenantBaseEntity extends AppBaseEntity {
  @Column({ type: 'char', length: 36 })
  tenantId!: string;
}

@Entity('plans')
export class Plan {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'varchar', length: 30, unique: true }) code!: string;
  @Column({ type: 'varchar', length: 80 }) name!: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) description!: string | null;
  @Column({ type: 'int', default: 0 }) priceMonthly!: number;
  @Column({ type: 'int', default: 0 }) priceYearly!: number;
  @Column({ type: 'boolean', default: false }) includesDomain!: boolean;
  @Column({ type: 'json', nullable: true }) features!: string[] | null;
  @Column({ type: 'int', default: 7 }) graceDays!: number;
  @Column({ type: 'int', default: 0 }) extraStoragePrice!: number;
  @Column({ type: 'int', default: 0 }) domainRegistrationPrice!: number;
  @Column({ type: 'int', default: 0 }) domainRenewalPrice!: number;
  @Column({ type: 'varchar', length: 3, default: 'INR' }) currency!: string;
  @Column({ type: 'int', default: 1 }) staffSeats!: number;
  @Column({ type: 'int', default: 100 }) articlesPerMonth!: number;
  @Column({ type: 'int', default: 1 }) storageGb!: number;
  @Column({ type: 'int', default: 0 }) epaperPagesPerMonth!: number;
  @Column({ type: 'int', default: 0 }) customDomains!: number;
  @Column({ type: 'int', default: 0 }) pushesPerMonth!: number;
  @Column({ type: 'boolean', default: false }) whiteLabel!: boolean;
  @Column({ type: 'int', default: 14 }) trialDays!: number;
  @Column({ type: 'boolean', default: true }) isActive!: boolean;
  @CreateDateColumn({ type: 'datetime', precision: 6 }) createdAt!: Date;
  @UpdateDateColumn({ type: 'datetime', precision: 6 }) updatedAt!: Date;
}

@Entity('tenants')
export class Tenant {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'varchar', length: 60, unique: true }) slug!: string;
  @Column({ type: 'varchar', length: 140 }) name!: string;
  @Column({ type: 'varchar', length: 255, nullable: true, unique: true }) primaryDomain!: string | null;
  @Column({ type: 'varchar', length: 30, default: 'trial' }) status!: string;
  @Column({ type: 'char', length: 36, nullable: true }) planId!: string | null;
  @Column({ type: 'varchar', length: 30, default: 'free' }) planCode!: string;
  @Column({ type: 'varchar', length: 20, default: 'monthly' }) planInterval!: string;
  @Column({ type: 'varchar', length: 10, default: 'te' }) publicLanguage!: string;
  @Column({ type: 'varchar', length: 10, default: 'en' }) dashboardLanguage!: string;
  @Column({ type: 'varchar', length: 10, default: 'te' }) contentLanguage!: string;
  @Column({ type: 'int', default: 0 }) extraStorageGb!: number;
  @Column({ type: 'json', nullable: true }) business!: Record<string, unknown> | null;
  @Column({ type: 'int', default: 0 }) onboardingStep!: number;
  @Column({ type: 'boolean', default: false }) onboardingCompleted!: boolean;
  @Column({ type: 'datetime', nullable: true }) trialEndsAt!: Date | null;
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 }) readerSubscriptionPrice!: string;
  @Column({ type: 'json', nullable: true }) settings!: Record<string, unknown>;
  @Column({ type: 'json', nullable: true }) branding!: Record<string, unknown>;
  @Column({ type: 'bigint', default: 0, transformer: bigintTransformer }) storageUsedBytes!: number;
  @Column({ type: 'bigint', default: 0, transformer: bigintTransformer }) bandwidthUsedBytes!: number;
  @Column({ type: 'varchar', length: 255, nullable: true }) razorpayCustomerId!: string | null;
  @Column({ type: 'varchar', length: 255, nullable: true }) razorpaySubscriptionId!: string | null;
  @Column({ type: 'datetime', nullable: true }) suspendedAt!: Date | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) suspensionReason!: string | null;
  @DeleteDateColumn({ type: 'datetime', nullable: true }) deletedAt!: Date | null;
  @CreateDateColumn({ type: 'datetime', precision: 6 }) createdAt!: Date;
  @UpdateDateColumn({ type: 'datetime', precision: 6 }) updatedAt!: Date;
}

@Entity('domains')
export class TenantDomain {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'char', length: 36 }) @Index() tenantId!: string;
  @Column({ type: 'varchar', length: 253, unique: true }) domain!: string;
  @Column({ type: 'varchar', length: 20, default: 'custom' }) kind!: string;
  @Column({ type: 'boolean', default: false }) isPrimary!: boolean;
  @Column({ type: 'varchar', length: 30, default: 'pending_dns' }) status!: string;
  @Column({ type: 'varchar', length: 20, default: 'caddy' }) provider!: string;
  @Column({ type: 'varchar', length: 20, default: 'txt' }) verificationMethod!: string;
  @Column({ type: 'varchar', length: 30, default: 'none' }) sslStatus!: string;
  @Column({ type: 'varchar', length: 80 }) verificationToken!: string;
  @Column({ type: 'datetime', nullable: true }) lastCheckedAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) dnsLastVerifiedAt!: Date | null;
  @Column({ type: 'json', nullable: true }) dnsRecords!: unknown[] | null;
  @Column({ type: 'datetime', nullable: true }) sslIssuedAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) sslExpiresAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) sslRenewedAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) expiresAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) renewedAt!: Date | null;
  @Column({ type: 'boolean', default: true }) autoRenew!: boolean;
  @Column({ type: 'datetime', nullable: true }) activatedAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) suspendedAt!: Date | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) suspensionReason!: string | null;
  @Column({ type: 'int', default: 0 }) provisionAttempts!: number;
  @Column({ type: 'varchar', length: 500, nullable: true }) failureReason!: string | null;
  @Column({ type: 'text', nullable: true }) lastError!: string | null;
  @CreateDateColumn({ type: 'datetime', precision: 6 }) createdAt!: Date;
  @UpdateDateColumn({ type: 'datetime', precision: 6 }) updatedAt!: Date;
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'char', length: 36, nullable: true }) @Index() tenantId!: string | null;
  @Column({ type: 'varchar', length: 100 }) name!: string;
  @Column({ type: 'varchar', length: 254, unique: true }) email!: string;
  @Column({ type: 'varchar', length: 255 }) passwordHash!: string;
  @Column({ type: 'varchar', length: 30 }) role!: string;
  @Column({ type: 'boolean', default: true }) isActive!: boolean;
  @Column({ type: 'boolean', default: false }) isTrustedReporter!: boolean;
  @Column({ type: 'boolean', default: false }) twoFactorEnabled!: boolean;
  @Column({ type: 'varchar', length: 500, nullable: true }) twoFactorSecret!: string | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) avatarKey!: string | null;
  @Column({ type: 'int', default: 0 }) failedAttempts!: number;
  @Column({ type: 'datetime', nullable: true }) lockedUntil!: Date | null;
  @Column({ type: 'datetime', nullable: true }) lastLoginAt!: Date | null;
  @Column({ type: 'json', nullable: true }) preferences!: Record<string, unknown>;
  @CreateDateColumn({ type: 'datetime', precision: 6 }) createdAt!: Date;
  @UpdateDateColumn({ type: 'datetime', precision: 6 }) updatedAt!: Date;
}

@Entity('refresh_tokens')
export class RefreshToken {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'char', length: 36 }) @Index() userId!: string;
  @Column({ type: 'char', length: 64, unique: true }) tokenHash!: string;
  @Column({ type: 'datetime' }) expiresAt!: Date;
  @Column({ type: 'datetime', nullable: true }) revokedAt!: Date | null;
  @Column({ type: 'varchar', length: 300, nullable: true }) userAgent!: string | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) ip!: string | null;
  @CreateDateColumn({ type: 'datetime', precision: 6 }) createdAt!: Date;
}

@Entity('otp_codes')
export class OtpCode {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'varchar', length: 254 }) @Index() email!: string;
  @Column({ type: 'char', length: 64 }) codeHash!: string;
  @Column({ type: 'datetime' }) expiresAt!: Date;
  @Column({ type: 'datetime', nullable: true }) consumedAt!: Date | null;
  @Column({ type: 'int', default: 0 }) attempts!: number;
  @CreateDateColumn({ type: 'datetime', precision: 6 }) createdAt!: Date;
}

@Entity('categories')
export class Category extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 80 }) slug!: string;
  @Column({ type: 'varchar', length: 80 }) nameTe!: string;
  @Column({ type: 'varchar', length: 80 }) nameEn!: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) descriptionTe!: string | null;
  @Column({ type: 'varchar', length: 10, default: '#b91c1c' }) color!: string;
  @Column({ type: 'int', default: 0 }) sortOrder!: number;
  @Column({ type: 'boolean', default: true }) isActive!: boolean;
  @Column({ type: 'boolean', default: true }) showInMenu!: boolean;
}

@Entity('districts')
export class District extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 80 }) slug!: string;
  @Column({ type: 'varchar', length: 80 }) name!: string;
  @Column({ type: 'varchar', length: 40 }) state!: string;
  @Column({ type: 'int', default: 0 }) sortOrder!: number;
  @Column({ type: 'boolean', default: true }) isActive!: boolean;
}

@Entity('tags')
export class Tag extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 80 }) slug!: string;
  @Column({ type: 'varchar', length: 80 }) name!: string;
}

@Entity('media')
export class Media extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 500 }) key!: string;
  @Column({ type: 'varchar', length: 20, default: 'image' }) kind!: string;
  @Column({ type: 'varchar', length: 100 }) mime!: string;
  @Column({ type: 'bigint', default: 0, transformer: bigintTransformer }) size!: number;
  @Column({ type: 'int', nullable: true }) width!: number | null;
  @Column({ type: 'int', nullable: true }) height!: number | null;
  @Column({ type: 'varchar', length: 300, nullable: true }) alt!: string | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) caption!: string | null;
  @Column({ type: 'varchar', length: 200, nullable: true }) credit!: string | null;
  @Column({ type: 'decimal', precision: 4, scale: 2, default: 0.5 }) focalX!: string;
  @Column({ type: 'decimal', precision: 4, scale: 2, default: 0.5 }) focalY!: string;
  @Column({ type: 'json', nullable: true }) variants!: Record<string, string>;
  @Column({ type: 'varchar', length: 500, nullable: true }) originalKey!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) createdBy!: string | null;
}

@Entity('articles')
export class Article extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 300 }) titleTe!: string;
  @Column({ type: 'varchar', length: 300, nullable: true }) titleEn!: string | null;
  @Column({ type: 'varchar', length: 180 }) slug!: string;
  @Column({ type: 'text', nullable: true }) summaryTe!: string | null;
  @Column({ type: 'text', nullable: true }) summaryEn!: string | null;
  @Column({ type: 'varchar', length: 400, nullable: true }) shortSummaryTe!: string | null;
  @Column({ type: 'longtext' }) bodyTe!: string;
  @Column({ type: 'longtext', nullable: true }) bodyEn!: string | null;
  @Column({ type: 'char', length: 36 }) @Index() categoryId!: string;
  @Column({ type: 'char', length: 36, nullable: true }) @Index() districtId!: string | null;
  @Column({ type: 'char', length: 36 }) @Index() authorId!: string;
  @Column({ type: 'char', length: 36, nullable: true }) imageId!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) mobileImageId!: string | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) imageCaption!: string | null;
  @Column({ type: 'varchar', length: 200, nullable: true }) imageCredit!: string | null;
  @Column({ type: 'varchar', length: 30, default: 'draft' }) @Index() status!: string;
  @Column({ type: 'boolean', default: false }) isBreaking!: boolean;
  @Column({ type: 'boolean', default: false }) sendPush!: boolean;
  @Column({ type: 'datetime', nullable: true }) @Index() publishedAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) scheduledAt!: Date | null;
  @Column({ type: 'varchar', length: 200, nullable: true }) seoTitle!: string | null;
  @Column({ type: 'varchar', length: 400, nullable: true }) seoDescription!: string | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) canonicalUrl!: string | null;
  @Column({ type: 'boolean', default: true }) allowComments!: boolean;
  @Column({ type: 'boolean', default: false }) isPremium!: boolean;
  @Column({ type: 'int', default: 0 }) views!: number;
  @Column({ type: 'int', default: 1 }) readingMinutes!: number;
  @Column({ type: 'varchar', length: 100, nullable: true }) source!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) createdBy!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) updatedBy!: string | null;
  @Column({ type: 'int', default: 1 }) revision!: number;
  @Column({ type: 'varchar', length: 10, default: 'te' }) contentLanguage!: string;
}

@Entity('article_tags')
export class ArticleTag extends TenantBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() articleId!: string;
  @Column({ type: 'char', length: 36 }) @Index() tagId!: string;
}

@Entity('article_revisions')
export class ArticleRevision extends TenantBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() articleId!: string;
  @Column({ type: 'json' }) snapshot!: Record<string, unknown>;
  @Column({ type: 'char', length: 36, nullable: true }) createdBy!: string | null;
  @Column({ type: 'int', default: 1 }) revision!: number;
}

@Entity('menus')
export class Menu extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 80 }) name!: string;
  @Column({ type: 'varchar', length: 30, default: 'header' }) location!: string;
  @Column({ type: 'json' }) items!: unknown[];
  @Column({ type: 'boolean', default: true }) isActive!: boolean;
}

@Entity('homepage_blocks')
export class HomepageBlock extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 30 }) type!: string;
  @Column({ type: 'varchar', length: 120, nullable: true }) titleTe!: string | null;
  @Column({ type: 'varchar', length: 120, nullable: true }) titleEn!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) categoryId!: string | null;
  @Column({ type: 'int', default: 0 }) sortOrder!: number;
  @Column({ type: 'boolean', default: true }) isActive!: boolean;
  @Column({ type: 'json', nullable: true }) config!: Record<string, unknown>;
}

@Entity('pages')
export class StaticPage extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 80 }) slug!: string;
  @Column({ type: 'varchar', length: 200 }) titleTe!: string;
  @Column({ type: 'varchar', length: 200, nullable: true }) titleEn!: string | null;
  @Column({ type: 'longtext' }) bodyTe!: string;
  @Column({ type: 'longtext', nullable: true }) bodyEn!: string | null;
  @Column({ type: 'boolean', default: true }) isPublished!: boolean;
}

@Entity('spot_news')
export class SpotNews extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 300 }) headlineTe!: string;
  @Column({ type: 'text' }) summaryTe!: string;
  @Column({ type: 'char', length: 36 }) @Index() categoryId!: string;
  @Column({ type: 'char', length: 36, nullable: true }) @Index() districtId!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) imageId!: string | null;
  @Column({ type: 'varchar', length: 1000, nullable: true }) videoUrl!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) audioId!: string | null;
  @Column({ type: 'varchar', length: 120, nullable: true }) credit!: string | null;
  @Column({ type: 'boolean', default: false }) isBreaking!: boolean;
  @Column({ type: 'varchar', length: 20, default: 'pending' }) @Index() status!: string;
  @Column({ type: 'datetime', nullable: true }) @Index() publishedAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) scheduledAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) expiresAt!: Date | null;
  @Column({ type: 'char', length: 36, nullable: true }) createdBy!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) approvedBy!: string | null;
  @Column({ type: 'datetime', nullable: true }) approvedAt!: Date | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) rejectionReason!: string | null;
}

@Entity('comments')
export class Comment extends TenantBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() articleId!: string;
  @Column({ type: 'char', length: 36, nullable: true }) userId!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) parentId!: string | null;
  @Column({ type: 'text' }) body!: string;
  @Column({ type: 'varchar', length: 100, nullable: true }) authorName!: string | null;
  @Column({ type: 'varchar', length: 20, default: 'pending' }) @Index() status!: string;
  @Column({ type: 'varchar', length: 64, nullable: true }) ip!: string | null;
}

@Entity('tips')
export class Tip extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 100 }) name!: string;
  @Column({ type: 'varchar', length: 30 }) phone!: string;
  @Column({ type: 'text' }) message!: string;
  @Column({ type: 'char', length: 36, nullable: true }) mediaId!: string | null;
  @Column({ type: 'varchar', length: 20, default: 'pending' }) @Index() status!: string;
  @Column({ type: 'varchar', length: 64, nullable: true }) ip!: string | null;
}

@Entity('bookmarks')
export class Bookmark extends TenantBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() userId!: string;
  @Column({ type: 'char', length: 36 }) @Index() articleId!: string;
}

@Entity('reading_history')
export class ReadingHistory extends TenantBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() userId!: string;
  @Column({ type: 'char', length: 36 }) @Index() articleId!: string;
  @Column({ type: 'datetime' }) readAt!: Date;
  @Column({ type: 'int', default: 0 }) progress!: number;
}

@Entity('newsletter_subscribers')
export class NewsletterSubscriber extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 254 }) email!: string;
  @Column({ type: 'varchar', length: 80, nullable: true }) name!: string | null;
  @Column({ type: 'boolean', default: true }) isActive!: boolean;
}

@Entity('ads')
export class Ad extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 100 }) name!: string;
  @Column({ type: 'varchar', length: 40 }) slot!: string;
  @Column({ type: 'varchar', length: 20, default: 'image' }) type!: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) imageKey!: string | null;
  @Column({ type: 'varchar', length: 1000, nullable: true }) targetUrl!: string | null;
  @Column({ type: 'text', nullable: true }) html!: string | null;
  @Column({ type: 'text', nullable: true }) adsenseCode!: string | null;
  @Column({ type: 'datetime', nullable: true }) startsAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) endsAt!: Date | null;
  @Column({ type: 'boolean', default: true }) isActive!: boolean;
  @Column({ type: 'int', default: 0 }) impressions!: number;
  @Column({ type: 'int', default: 0 }) clicks!: number;
}

@Entity('ad_events')
export class AdEvent extends TenantBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() adId!: string;
  @Column({ type: 'varchar', length: 20 }) type!: string;
  @Column({ type: 'varchar', length: 64, nullable: true }) ip!: string | null;
}

@Entity('epaper_editions')
export class EpaperEdition extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 100 }) editionName!: string;
  @Column({ type: 'varchar', length: 80 }) editionSlug!: string;
  @Column({ type: 'date' }) publishDate!: string;
  @Column({ type: 'boolean', default: false }) isPremium!: boolean;
  @Column({ type: 'varchar', length: 20, default: 'processing' }) @Index() status!: string;
  @Column({ type: 'int', default: 0 }) pageCount!: number;
  @Column({ type: 'varchar', length: 500, nullable: true }) pdfKey!: string | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) pagesPrefix!: string | null;
  @Column({ type: 'text', nullable: true }) error!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) createdBy!: string | null;
  @Column({ type: 'datetime', nullable: true }) readyAt!: Date | null;
}

@Entity('epaper_pages')
export class EpaperPage extends TenantBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() editionId!: string;
  @Column({ type: 'int' }) pageNumber!: number;
  @Column({ type: 'varchar', length: 500 }) thumbKey!: string;
  @Column({ type: 'varchar', length: 500 }) medKey!: string;
  @Column({ type: 'varchar', length: 500 }) highKey!: string;
  @Column({ type: 'int', default: 0 }) width!: number;
  @Column({ type: 'int', default: 0 }) height!: number;
  @Column({ type: 'json', nullable: true }) hotspots!: unknown[] | null;
}

@Entity('epaper_clips')
export class EpaperClip extends TenantBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() pageId!: string;
  @Column({ type: 'varchar', length: 500 }) key!: string;
  @Column({ type: 'int' }) x!: number;
  @Column({ type: 'int' }) y!: number;
  @Column({ type: 'int' }) width!: number;
  @Column({ type: 'int' }) height!: number;
  @Column({ type: 'varchar', length: 64, unique: true }) shareToken!: string;
  @Column({ type: 'char', length: 36, nullable: true }) createdBy!: string | null;
}

@Entity('reader_subscriptions')
export class ReaderSubscription extends TenantBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() userId!: string;
  @Column({ type: 'varchar', length: 30, default: 'active' }) @Index() status!: string;
  @Column({ type: 'int', default: 0 }) amount!: number;
  @Column({ type: 'datetime' }) startsAt!: Date;
  @Column({ type: 'datetime' }) endsAt!: Date;
  @Column({ type: 'varchar', length: 120, nullable: true }) razorpaySubscriptionId!: string | null;
  @Column({ type: 'varchar', length: 120, nullable: true }) razorpayPaymentId!: string | null;
}

@Entity('tenant_subscriptions')
export class TenantSubscription {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'char', length: 36 }) @Index() tenantId!: string;
  @Column({ type: 'varchar', length: 30 }) planCode!: string;
  @Column({ type: 'varchar', length: 20, default: 'monthly' }) interval!: string;
  @Column({ type: 'varchar', length: 30 }) provider!: string;
  @Column({ type: 'varchar', length: 30 }) status!: string;
  @Column({ type: 'int', default: 0 }) amount!: number;
  @Column({ type: 'varchar', length: 40, nullable: true }) couponCode!: string | null;
  @Column({ type: 'int', default: 0 }) discountAmount!: number;
  @Column({ type: 'boolean', default: true }) autoRenew!: boolean;
  @Column({ type: 'datetime', nullable: true }) suspendedAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) cancelledAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) trialEndsAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) currentPeriodStart!: Date | null;
  @Column({ type: 'datetime', nullable: true }) currentPeriodEnd!: Date | null;
  @Column({ type: 'datetime', nullable: true }) graceEndsAt!: Date | null;
  @Column({ type: 'varchar', length: 120, nullable: true }) razorpaySubscriptionId!: string | null;
  @Column({ type: 'json', nullable: true }) metadata!: Record<string, unknown> | null;
  @CreateDateColumn({ type: 'datetime', precision: 6 }) createdAt!: Date;
  @UpdateDateColumn({ type: 'datetime', precision: 6 }) updatedAt!: Date;
}

@Entity('payments')
export class Payment extends TenantBaseEntity {
  @Column({ type: 'char', length: 36, nullable: true }) userId!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) subscriptionId!: string | null;
  @Column({ type: 'varchar', length: 30 }) provider!: string;
  @Column({ type: 'varchar', length: 120, unique: true }) idempotencyKey!: string;
  @Column({ type: 'varchar', length: 120, nullable: true }) providerPaymentId!: string | null;
  @Column({ type: 'int' }) amount!: number;
  @Column({ type: 'varchar', length: 3, default: 'INR' }) currency!: string;
  @Column({ type: 'varchar', length: 30, default: 'created' }) status!: string;
  @Column({ type: 'json', nullable: true }) payload!: Record<string, unknown> | null;
}

@Entity('invoices')
export class Invoice extends TenantBaseEntity {
  @Column({ type: 'char', length: 36, nullable: true }) paymentId!: string | null;
  @Column({ type: 'varchar', length: 40 }) number!: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) pdfKey!: string | null;
  @Column({ type: 'int' }) amount!: number;
  @Column({ type: 'int', default: 0 }) gstAmount!: number;
  @Column({ type: 'varchar', length: 30, default: 'issued' }) status!: string;
}

@Entity('push_subscriptions')
export class PushSubscription extends TenantBaseEntity {
  @Column({ type: 'char', length: 36, nullable: true }) userId!: string | null;
  @Column({ type: 'varchar', length: 64, unique: true }) endpointHash!: string;
  @Column({ type: 'text' }) endpoint!: string;
  @Column({ type: 'text' }) p256dh!: string;
  @Column({ type: 'text' }) auth!: string;
  @Column({ type: 'json', nullable: true }) topics!: string[];
  @Column({ type: 'boolean', default: true }) isActive!: boolean;
  @Column({ type: 'int', default: 0 }) failureCount!: number;
  @Column({ type: 'datetime', nullable: true }) lastSuccessAt!: Date | null;
}

@Entity('push_campaigns')
export class PushCampaign extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 160 }) title!: string;
  @Column({ type: 'varchar', length: 500 }) body!: string;
  @Column({ type: 'varchar', length: 500, default: '/' }) url!: string;
  @Column({ type: 'json', nullable: true }) topics!: string[];
  @Column({ type: 'varchar', length: 20, default: 'draft' }) status!: string;
  @Column({ type: 'int', default: 0 }) sentCount!: number;
  @Column({ type: 'int', default: 0 }) failedCount!: number;
  @Column({ type: 'char', length: 36, nullable: true }) createdBy!: string | null;
  @Column({ type: 'datetime', nullable: true }) sentAt!: Date | null;
}

@Entity('push_deliveries')
export class PushDelivery extends TenantBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() campaignId!: string;
  @Column({ type: 'char', length: 36 }) subscriptionId!: string;
  @Column({ type: 'varchar', length: 20 }) status!: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) error!: string | null;
}

@Entity('redirects')
export class Redirect extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 500 }) fromPath!: string;
  @Column({ type: 'varchar', length: 500 }) toPath!: string;
  @Column({ type: 'int', default: 301 }) statusCode!: number;
  @Column({ type: 'boolean', default: true }) isActive!: boolean;
}

@Entity('audit_logs')
export class AuditLog {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'char', length: 36, nullable: true }) @Index() tenantId!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) userId!: string | null;
  @Column({ type: 'varchar', length: 100 }) action!: string;
  @Column({ type: 'varchar', length: 80, nullable: true }) entityType!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) entityId!: string | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) ip!: string | null;
  @Column({ type: 'json', nullable: true }) metadata!: Record<string, unknown> | null;
  @CreateDateColumn({ type: 'datetime', precision: 6 }) createdAt!: Date;
}

@Entity('jobs')
export class Job {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'char', length: 36, nullable: true }) @Index() tenantId!: string | null;
  @Column({ type: 'varchar', length: 50 }) queue!: string;
  @Column({ type: 'varchar', length: 80 }) type!: string;
  @Column({ type: 'json', nullable: true }) payload!: Record<string, unknown> | null;
  @Column({ type: 'varchar', length: 20, default: 'queued' }) @Index() status!: string;
  @Column({ type: 'int', default: 0 }) attempts!: number;
  @Column({ type: 'int', default: 5 }) maxAttempts!: number;
  @Column({ type: 'datetime' }) availableAt!: Date;
  @Column({ type: 'datetime', nullable: true }) lockedAt!: Date | null;
  @Column({ type: 'varchar', length: 100, nullable: true }) lockedBy!: string | null;
  @Column({ type: 'text', nullable: true }) lastError!: string | null;
  @Column({ type: 'json', nullable: true }) result!: Record<string, unknown> | null;
  @Column({ type: 'datetime', nullable: true }) completedAt!: Date | null;
  @CreateDateColumn({ type: 'datetime', precision: 6 }) createdAt!: Date;
  @UpdateDateColumn({ type: 'datetime', precision: 6 }) updatedAt!: Date;
}


@Entity('impersonation_tokens')
export class ImpersonationToken {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'char', length: 64, unique: true }) tokenHash!: string;
  @Column({ type: 'char', length: 36 }) tenantId!: string;
  @Column({ type: 'char', length: 36 }) userId!: string;
  @Column({ type: 'char', length: 36 }) actorId!: string;
  @Column({ type: 'datetime' }) expiresAt!: Date;
  @Column({ type: 'datetime', nullable: true }) consumedAt!: Date | null;
  @CreateDateColumn({ type: 'datetime', precision: 6 }) createdAt!: Date;
}

@Entity('platform_settings')
export class PlatformSetting {
  @Column({ type: 'varchar', length: 100, primary: true }) key!: string;
  @Column({ type: 'json' }) value!: unknown;
  @UpdateDateColumn({ type: 'datetime', precision: 6 }) updatedAt!: Date;
}

@Entity('feature_flags')
export class FeatureFlag {
  @Column({ type: 'varchar', length: 100, primary: true }) key!: string;
  @Column({ type: 'boolean', default: false }) enabled!: boolean;
  @Column({ type: 'varchar', length: 300, nullable: true }) description!: string | null;
  @UpdateDateColumn({ type: 'datetime', precision: 6 }) updatedAt!: Date;
}

@Entity('galleries')
export class Gallery extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 200 }) titleTe!: string;
  @Column({ type: 'varchar', length: 180 }) slug!: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) coverImageKey!: string | null;
  @Column({ type: 'json', nullable: true }) mediaIds!: string[];
  @Column({ type: 'boolean', default: false }) isPublished!: boolean;
}

@Entity('videos')
export class Video extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 200 }) titleTe!: string;
  @Column({ type: 'varchar', length: 20, default: 'youtube' }) source!: string;
  @Column({ type: 'varchar', length: 1000 }) sourceUrl!: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) thumbnailKey!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) categoryId!: string | null;
  @Column({ type: 'boolean', default: false }) isPublished!: boolean;
  @Column({ type: 'int', default: 0 }) views!: number;
}

@Entity('web_stories')
export class WebStory extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 200 }) titleTe!: string;
  @Column({ type: 'varchar', length: 180 }) slug!: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) coverImageKey!: string | null;
  @Column({ type: 'json' }) slides!: unknown[];
  @Column({ type: 'boolean', default: false }) isPublished!: boolean;
}

@Entity('podcasts')
export class Podcast extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 200 }) titleTe!: string;
  @Column({ type: 'text', nullable: true }) descriptionTe!: string | null;
  @Column({ type: 'varchar', length: 500 }) audioKey!: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) coverKey!: string | null;
  @Column({ type: 'boolean', default: false }) isPublished!: boolean;
}

@Entity('cartoons')
export class Cartoon extends TenantBaseEntity {
  @Column({ type: 'varchar', length: 200 }) titleTe!: string;
  @Column({ type: 'varchar', length: 500 }) imageKey!: string;
  @Column({ type: 'varchar', length: 100, nullable: true }) artist!: string | null;
  @Column({ type: 'date' }) publishDate!: string;
  @Column({ type: 'boolean', default: true }) isPublished!: boolean;
}

@Entity('article_views')
export class ArticleView {
@PrimaryGeneratedColumn('uuid') id!: string;
@Column({ type: 'char', length: 36 }) @Index() tenantId!: string;
@Column({ type: 'char', length: 36 }) @Index() articleId!: string;
@Column({ type: 'datetime' }) @Index() viewedAt!: Date;
@Column({ type: 'varchar', length: 64, nullable: true }) sessionHash!: string | null;
@Column({ type: 'varchar', length: 64, nullable: true }) ipHash!: string | null;
}

@Entity('horoscopes')
export class Horoscope extends TenantBaseEntity {
  @Column({ type: 'date' }) date!: string;
  @Column({ type: 'varchar', length: 30 }) sign!: string;
  @Column({ type: 'text' }) textTe!: string;
}

@Entity('domain_provisioning_logs')
export class DomainProvisioningLog extends AppBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() tenantId!: string;
  @Column({ type: 'char', length: 36, nullable: true }) @Index() domainId!: string | null;
  @Column({ type: 'varchar', length: 60 }) action!: string;
  @Column({ type: 'varchar', length: 20 }) status!: string;
  @Column({ type: 'varchar', length: 1000, nullable: true }) message!: string | null;
  @Column({ type: 'json', nullable: true }) detail!: Record<string, unknown> | null;
  @Column({ type: 'char', length: 36, nullable: true }) actorId!: string | null;
}

@Entity('domain_renewals')
export class DomainRenewal extends AppBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() tenantId!: string;
  @Column({ type: 'char', length: 36 }) @Index() domainId!: string;
  @Column({ type: 'int', default: 1 }) years!: number;
  @Column({ type: 'int', default: 0 }) amount!: number;
  @Column({ type: 'char', length: 36, nullable: true }) invoiceId!: string | null;
  @Column({ type: 'datetime' }) expiresAt!: Date;
  @Column({ type: 'varchar', length: 300, nullable: true }) notes!: string | null;
}

@Entity('platform_invoices')
export class PlatformInvoice extends AppBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() tenantId!: string;
  @Column({ type: 'char', length: 36, nullable: true }) subscriptionId!: string | null;
  @Column({ type: 'varchar', length: 50, unique: true }) number!: string;
  @Column({ type: 'varchar', length: 20, default: 'monthly' }) interval!: string;
  @Column({ type: 'varchar', length: 20, default: 'issued' }) status!: string;
  @Column({ type: 'int', default: 0 }) amount!: number;
  @Column({ type: 'int', default: 0 }) discountAmount!: number;
  @Column({ type: 'int', default: 0 }) gstAmount!: number;
  @Column({ type: 'int', default: 0 }) totalAmount!: number;
  @Column({ type: 'varchar', length: 3, default: 'INR' }) currency!: string;
  @Column({ type: 'datetime' }) periodStart!: Date;
  @Column({ type: 'datetime' }) periodEnd!: Date;
  @Column({ type: 'datetime', nullable: true }) dueAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) paidAt!: Date | null;
  @Column({ type: 'json', nullable: true }) lineItems!: unknown[] | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) notes!: string | null;
}

@Entity('platform_payments')
export class PlatformPayment extends AppBaseEntity {
  @Column({ type: 'char', length: 36 }) @Index() tenantId!: string;
  @Column({ type: 'char', length: 36, nullable: true }) invoiceId!: string | null;
  @Column({ type: 'char', length: 36, nullable: true }) subscriptionId!: string | null;
  @Column({ type: 'varchar', length: 30, default: 'manual' }) provider!: string;
  @Column({ type: 'varchar', length: 120, nullable: true }) providerPaymentId!: string | null;
  @Column({ type: 'varchar', length: 120, unique: true }) idempotencyKey!: string;
  @Column({ type: 'int', default: 0 }) amount!: number;
  @Column({ type: 'varchar', length: 3, default: 'INR' }) currency!: string;
  @Column({ type: 'varchar', length: 30, default: 'captured' }) status!: string;
  @Column({ type: 'json', nullable: true }) metadata!: Record<string, unknown> | null;
}

@Entity('coupons')
export class Coupon extends AppBaseEntity {
  @Column({ type: 'varchar', length: 40, unique: true }) code!: string;
  @Column({ type: 'varchar', length: 200, nullable: true }) description!: string | null;
  @Column({ type: 'int', default: 0 }) percentOff!: number;
  @Column({ type: 'int', default: 0 }) amountOff!: number;
  @Column({ type: 'varchar', length: 30, nullable: true }) appliesToPlan!: string | null;
  @Column({ type: 'int', nullable: true }) maxRedemptions!: number | null;
  @Column({ type: 'int', default: 0 }) redeemed!: number;
  @Column({ type: 'datetime', nullable: true }) startsAt!: Date | null;
  @Column({ type: 'datetime', nullable: true }) expiresAt!: Date | null;
  @Column({ type: 'boolean', default: true }) isActive!: boolean;
}

@Entity('platform_notifications')
export class PlatformNotification extends AppBaseEntity {
  @Column({ type: 'varchar', length: 60 }) type!: string;
  @Column({ type: 'varchar', length: 200 }) title!: string;
  @Column({ type: 'varchar', length: 1000 }) message!: string;
  @Column({ type: 'varchar', length: 20, default: 'info' }) severity!: string;
  @Column({ type: 'char', length: 36, nullable: true }) @Index() tenantId!: string | null;
  @Column({ type: 'datetime', nullable: true }) readAt!: Date | null;
  @Column({ type: 'json', nullable: true }) metadata!: Record<string, unknown> | null;
}

export const ENTITIES = [
  Plan, Tenant, TenantDomain, User, RefreshToken, OtpCode, Category, District, Tag, Media,
  Article, ArticleView, ArticleTag, ArticleRevision, Menu, HomepageBlock, StaticPage, SpotNews, Comment,
  Tip, Bookmark, ReadingHistory, NewsletterSubscriber, Ad, AdEvent, EpaperEdition, EpaperPage,
  EpaperClip, ReaderSubscription, TenantSubscription, Payment, Invoice, PushSubscription,
  PushCampaign, PushDelivery, Redirect, AuditLog, Job, PlatformSetting, FeatureFlag, Gallery,
  Video, WebStory, Podcast, Cartoon, Horoscope, DomainProvisioningLog, DomainRenewal,
  PlatformInvoice, PlatformPayment, Coupon, PlatformNotification,
] as const;