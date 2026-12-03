import { config } from 'dotenv';
import { join } from 'node:path';
config({ path: join(__dirname, '..', '..', '..', '.env') });
process.env.NODE_ENV = process.env.NODE_ENV ?? 'test';
process.env.LOG_LEVEL = 'error';
