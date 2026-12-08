import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const distDir = resolve(root, 'dist');

if (!existsSync(distDir)) {
  throw new Error('Missing dist directory. Run the Vite build first.');
}

const entries = ['data', 'assets'];

mkdirSync(distDir, { recursive: true });

for (const entry of entries) {
  const source = resolve(root, entry);
  const destination = resolve(distDir, entry);
  if (!existsSync(source)) continue;
  cpSync(source, destination, { recursive: true, force: true });
}
