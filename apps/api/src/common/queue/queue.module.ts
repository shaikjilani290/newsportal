import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Job } from '../../database/entities';
import { AppConfigService } from '../../config/app-config.service';
import { MysqlQueue } from './mysql.queue';
import { RedisQueue } from './redis.queue';
import { JOB_QUEUE } from './queue.interface';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([Job])],
  providers: [
    MysqlQueue,
    {
      provide: JOB_QUEUE,
      inject: [AppConfigService, MysqlQueue],
      useFactory: (config: AppConfigService, mysql: MysqlQueue) => config.value.QUEUE_DRIVER === 'redis' ? new RedisQueue(config) : mysql,
    },
  ],
  exports: [JOB_QUEUE, MysqlQueue],
})
export class QueueModule {}
