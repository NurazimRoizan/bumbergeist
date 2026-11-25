// Prints the gzipped size of every built script and style, and which ones index.html loads first.
//   npm run build && node scripts/bundle-sizes.mjs
// With --darwin-budget it also fails (exit code 1) when the Darwin screen's script or styles grow past the budget set
// in .kiro/specs/darwin-playable/tasks.md (task 9.2), or when the first page loads any Darwin code.
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const DARWIN_BUDGET_KB = { js: 64, css: 6 };

const gz = (file) => gzipSync(readFileSync(file), { level: 9 }).length / 1024;
const names = readdirSync('dist/assets').filter((n) => /\.(js|css)$/.test(n));
for (const name of names) {
  console.log(name.padEnd(36), gz(join('dist/assets', name)).toFixed(1).padStart(7), 'KB gzipped');
}
const html = readFileSync('dist/index.html', 'utf8');
const first = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => m[1]);
console.log('index.html loads:', first.join(', '));

if (process.argv.includes('--darwin-budget')) {
  const failures = [];
  for (const ext of ['js', 'css']) {
    const files = names.filter((n) => n.startsWith('DarwinScreen-') && n.endsWith(`.${ext}`));
    if (files.length === 0) failures.push(`no Darwin .${ext} file was built`);
    for (const file of files) {
      const size = gz(join('dist/assets', file));
      if (size > DARWIN_BUDGET_KB[ext]) failures.push(`${file} is ${size.toFixed(1)} KB, over the ${DARWIN_BUDGET_KB[ext]} KB budget`);
    }
  }
  if (first.some((path) => path.includes('DarwinScreen'))) failures.push('the first page loads Darwin code');
  if (failures.length > 0) {
    console.error(`Darwin budget: ${failures.join('; ')}`);
    process.exit(1);
  }
  console.log(`Darwin budget: within ${DARWIN_BUDGET_KB.js} KB of script and ${DARWIN_BUDGET_KB.css} KB of styles, and not on the first page.`);
}
