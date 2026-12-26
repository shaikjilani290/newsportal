import { DataSource } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { ENTITIES } from './entities';
import { assertSafeTestDatabase, isLoopbackHost, loadEnv } from '../config/env';

let dataSource: DataSource | null = null;

export function createDataSource(database?: string): DataSource {
  const env = loadEnv();
  assertSafeTestDatabase({ ...env, DB_NAME: database ?? env.DB_NAME });
  return new DataSource({
    type: 'mysql',
    host: env.DB_HOST,
    port: env.DB_PORT,
    username: env.DB_USER,
    password: env.DB_PASSWORD,
    database: database ?? env.DB_NAME,
    charset: 'utf8mb4_unicode_ci',
    timezone: 'Z',
    synchronize: false,
    logging: env.DB_LOGGING,
    entities: [...ENTITIES],
    migrations: [__dirname + '/migrations/*{.ts,.js}'],
    migrationsTableName: 'typeorm_migrations',
    namingStrategy: new SnakeNamingStrategy(),
    extra: {
      connectionLimit: 15,
      supportBigNumbers: true,
      bigNumberStrings: false,
      dateStrings: false,
      // MySQL 8 defaults to caching_sha2_password. After a server restart the
      // first authentication runs in "full" mode, which over a plain connection
      // needs the server RSA public key; mysql2 refuses to fetch it unless
      // allowPublicKeyRetrieval is set (ER_PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED).
      // Enabled only for loopback hosts (isLoopbackHost); remote hosts keep the
      // secure default so they must authenticate over TLS instead.
      allowPublicKeyRetrieval: isLoopbackHost(env.DB_HOST),
    },
  });
}

export function getDataSource(): DataSource {
  if (!dataSource) dataSource = createDataSource();
  return dataSource;
}

export async function initDataSource(database?: string): Promise<DataSource> {
  if (!dataSource) {
    dataSource = createDataSource(database);
    await dataSource.initialize();
  }
  return dataSource;
}

export async function closeDataSource(): Promise<void> {
  if (dataSource) {
    await dataSource.destroy();
    dataSource = null;
  }
}
