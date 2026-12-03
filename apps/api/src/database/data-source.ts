import { DataSource } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { ENTITIES } from './entities';
import { loadEnv } from '../config/env';

let dataSource: DataSource | null = null;

export function createDataSource(database?: string): DataSource {
  const env = loadEnv();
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
