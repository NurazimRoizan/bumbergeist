// The level lab command (campaign requirement 4.4): npm run level-lab -- C1-1 C1-3 --budget 5000 --max-length 4
//   --stickers PEEK_HOP,BONK_HAMMER   (or: --stickers all)
// With no level ids it searches every level. It runs under Node through vitest (the project has no other TypeScript
// runner) and is not part of the app bundle. The words are passed on in LEVEL_LAB_ARGS and read by
// src/campaign/lab/levelLab.report.test.ts.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vitest = path.join(root, 'node_modules', 'vitest', 'vitest.mjs');

const result = spawnSync(
  process.execPath,
  [vitest, '--run', 'src/campaign/lab/levelLab.report.test.ts', '--reporter=default'],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, LEVEL_LAB_ARGS: JSON.stringify(process.argv.slice(2)) },
  },
);
process.exit(result.status ?? 1);
