import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { EpaperClip, EpaperEdition, EpaperPage, ReaderSubscription } from '../database/entities';
import { EpaperService } from './epaper.service';
import { AdminEpaperController, PublicEpaperController } from './epaper.controller';

@Module({
  imports: [TypeOrmModule.forFeature([EpaperEdition, EpaperPage, EpaperClip, ReaderSubscription]), JwtModule.register({})],
  controllers: [AdminEpaperController, PublicEpaperController],
  providers: [EpaperService],
  exports: [EpaperService],
})
export class EpaperModule {}