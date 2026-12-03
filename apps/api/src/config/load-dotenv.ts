import * as fs from 'node:fs';
import * as path from 'node:path';
import * as dotenv from 'dotenv';

export function loadDotenv(): void {
  let current = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    const candidate = path.join(current, '.env');
    if (fs.existsSync(candidate)) {
      dotenv.config({ path: candidate });
      return;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  dotenv.config();
}
