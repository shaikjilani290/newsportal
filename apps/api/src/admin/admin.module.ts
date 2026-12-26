import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Ad, Article, ArticleView, ArticleRevision, ArticleTag, AuditLog, Category, Comment, District, EpaperEdition,
  HomepageBlock, Job, Media, Menu, NewsletterSubscriber, Payment, Plan, ReaderSubscription, Redirect, SpotNews, StaticPage,
  Tag, Tenant, TenantDomain, TenantSubscription, Tip, User,
} from '../database/entities';
import { ArticlesController } from './articles.controller';
import { ArticlesService } from './articles.service';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { TaxonomyController } from './taxonomy.controller';
import { TaxonomyService } from './taxonomy.service';
import { SettingsController, DomainAskController } from './settings.controller';
import { SettingsService } from './settings.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { AdminCommonService } from './admin-common.service';
import { RevalidateService } from './revalidate.service';
import { ScheduledPublishService } from './scheduled-publish.service';
import { PublicSpotController } from '../public/public-spot.controller';
import { SiteController } from './site.controller';
import { SiteService } from './site.service';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

@Module({
  imports: [TypeOrmModule.forFeature([
    Article, ArticleView, ArticleTag, ArticleRevision, Category, District, Tag, Media, User, Menu, HomepageBlock,
    StaticPage, Ad, Redirect, NewsletterSubscriber, Comment, Tip, SpotNews, Tenant, Plan, TenantDomain,
    TenantSubscription, AuditLog, Job, EpaperEdition, Payment, ReaderSubscription,
  ])],
  controllers: [
    ArticlesController, MediaController, TaxonomyController, SettingsController, DomainAskController,
    UsersController, ContentController, PublicSpotController, SiteController, SubscriptionsController, AnalyticsController,
  ],
  providers: [
    ArticlesService, MediaService, TaxonomyService, SettingsService, UsersService, ContentService,
    AdminCommonService, RevalidateService, ScheduledPublishService, SiteService, SubscriptionsService, AnalyticsService,
  ],
  exports: [AdminCommonService, RevalidateService, ScheduledPublishService],
})
export class AdminModule {}