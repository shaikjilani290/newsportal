import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Ad, Article, Cartoon, Category, Comment, District, EpaperEdition, EpaperPage, Gallery,
  HomepageBlock, Horoscope, Media, Menu, NewsletterSubscriber, Podcast, PushCampaign,
  SpotNews, StaticPage, Tenant, TenantDomain, Tip, Video, WebStory,
} from '../database/entities';
import { PublicController } from './public.controller';
import { PublicService } from './public.service';

@Module({
  imports: [TypeOrmModule.forFeature([
    Article, Category, District, Media, Menu, HomepageBlock, Ad, EpaperEdition, EpaperPage,
    NewsletterSubscriber, StaticPage, PushCampaign, Video, WebStory, Podcast, Cartoon,
    Horoscope, Gallery, Comment, Tip, Tenant, TenantDomain, SpotNews,
  ])],
  controllers: [PublicController],
  providers: [PublicService],
  exports: [PublicService],
})
export class PublicModule {}
