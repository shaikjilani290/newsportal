import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { loadDotenv } from '../config/load-dotenv';
import { loadEnv } from '../config/env';

loadDotenv();
import { ENTITIES } from './entities';

const env = loadEnv();

@Global()
@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'mysql',
      host: env.DB_HOST,
      port: env.DB_PORT,
      username: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
      charset: 'utf8mb4_unicode_ci',
      timezone: 'Z',
      synchronize: false,
      logging: env.DB_LOGGING,
      entities: [...ENTITIES],
      namingStrategy: new SnakeNamingStrategy(),
      extra: { connectionLimit: 20, supportBigNumbers: true, dateStrings: false },
    }),
  ],
})
export class DatabaseModule {}
