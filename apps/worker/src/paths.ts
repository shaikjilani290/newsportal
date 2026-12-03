import * as path from 'node:path';

export function repoRoot(): string {
  return path.resolve(__dirname, '../../..');
}

export function resolveFromRepo(target: string): string {
  return path.isAbsolute(target) ? target : path.resolve(repoRoot(), target);
}
