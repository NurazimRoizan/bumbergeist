// Prints the gzipped size of every built script and style, and which ones index.html loads first.
//   npm run build && node scripts/bundle-sizes.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const kb = (file) => (gzipSync(readFileSync(file), { level: 9 }).length / 1024).toFixed(1);
for (const name of readdirSync('dist/assets').filter((n) => /\.(js|css)$/.test(n))) {
  console.log(name.padEnd(36), kb(join('dist/assets', name)).padStart(7), 'KB gzipped');
}
const html = readFileSync('dist/index.html', 'utf8');
console.log('index.html loads:', [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => m[1]).join(', '));
