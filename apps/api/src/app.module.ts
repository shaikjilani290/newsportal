import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { CommonModule } from './common/common.module';
import { DatabaseModule } from './database/database.module';
import { StorageModule } from './common/storage/storage.module';
import { QueueModule } from './common/queue/queue.module';
import { SearchModule } from './common/search/search.module';
import { AuthModule } from './auth/auth.module';
import { TenantMiddleware } from './common/tenant/tenant.middleware';
import { AuthGuard } from './common/guards/auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { CsrfGuard } from './common/guards/csrf.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { TenantGuard } from './common/guards/tenant.guard';
import { HealthController } from './health/health.controller';
import { MediaController } from './common/media/media.controller';
import { PublicModule } from './public/public.module';
import { AdminModule } from './admin/admin.module';
import { SuperAdminModule } from './superadmin/superadmin.module';
import { ReaderModule } from './reader/reader.module';
import { EpaperModule } from './epaper/epaper.module';
import { PushModule } from './push/push.module';
import { PaymentsModule } from './payments/payments.module';

@Module({
  imports: [
    DatabaseModule,
    CommonModule,
    StorageModule,
    QueueModule,
    SearchModule,
    ScheduleModule.forRoot(),
    AuthModule,
    PublicModule,
    AdminModule,
    ReaderModule,
    EpaperModule,
    PushModule,
    PaymentsModule,
    SuperAdminModule,
  ],
  controllers: [HealthController, MediaController],
  providers: [
    RateLimitGuard,
    { provide: APP_GUARD, useExisting: RateLimitGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: TenantGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(TenantMiddleware).forRoutes('*');
  }
}