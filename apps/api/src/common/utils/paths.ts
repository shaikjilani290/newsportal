import * as fs from 'node:fs';
import * as path from 'node:path';

let cachedRoot: string | null = null;

export function findRepoRoot(start = process.cwd()): string {
  if (cachedRoot) return cachedRoot;
  let current = path.resolve(start);
  for (let i = 0; i < 8; i += 1) {
    if (fs.existsSync(path.join(current, 'pnpm-workspace.yaml'))) {
      cachedRoot = current;
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  cachedRoot = path.resolve(start);
  return cachedRoot;
}

export function resolveFromRepo(value: string): string {
  if (path.isAbsolute(value)) return value;
  return path.resolve(findRepoRoot(), value);
}
