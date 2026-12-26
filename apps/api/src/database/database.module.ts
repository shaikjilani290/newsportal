import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { loadDotenv } from '../config/load-dotenv';
import { assertSafeTestDatabase, isLoopbackHost, loadEnv } from '../config/env';

loadDotenv();
import { ENTITIES } from './entities';

const env = loadEnv();
assertSafeTestDatabase(env);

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
      extra: {
        connectionLimit: 20,
        supportBigNumbers: true,
        dateStrings: false,
        // See data-source.ts: after a MySQL restart the first caching_sha2
        // authentication needs the server RSA key. Allow fetching it only on
        // loopback; remote database hosts must use TLS (secure default kept).
        allowPublicKeyRetrieval: isLoopbackHost(env.DB_HOST),
      },
    }),
  ],
})
export class DatabaseModule {}
