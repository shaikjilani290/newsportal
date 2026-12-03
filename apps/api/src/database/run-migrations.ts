import 'reflect-metadata';
import { loadDotenv } from '../config/load-dotenv';
loadDotenv();
import { createDataSource } from './data-source';
import { loadEnv } from '../config/env';

async function main() {
  const env = loadEnv();
  const ds = createDataSource(process.argv[2] ?? env.DB_NAME);
  await ds.initialize();
  const applied = await ds.runMigrations({ transaction: 'each' });
  if (applied.length === 0) console.log('No pending migrations.');
  else applied.forEach((m) => console.log('Applied ' + m.name));
  await ds.destroy();
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
