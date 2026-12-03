import 'reflect-metadata';
import { loadDotenv } from '../config/load-dotenv';
loadDotenv();
import { createDataSource } from './data-source';
async function main() {
  const ds = createDataSource();
  await ds.initialize();
  await ds.undoLastMigration({ transaction: 'each' });
  await ds.destroy();
}
main().catch((err) => { console.error(err); process.exit(1); });
