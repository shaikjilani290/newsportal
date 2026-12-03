import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Article, Bookmark, Comment, ReaderSubscription, ReadingHistory, User } from '../database/entities';
import { ReaderController } from './reader.controller';
import { ReaderService } from './reader.service';

@Module({
  imports: [TypeOrmModule.forFeature([Bookmark, ReadingHistory, ReaderSubscription, User, Article, Comment])],
  controllers: [ReaderController],
  providers: [ReaderService],
})
export class ReaderModule {}
