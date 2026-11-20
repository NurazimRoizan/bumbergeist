// The daily pool generator command (daily-puzzle requirement 3.1):
//   npm run daily-gen -- --count 406 --seed 1 --time-limit 30 --resume --out src/daily/pool.json
// It runs under Node through vitest (the project has no other TypeScript runner) and is not part of the app bundle.
// The words are passed on in DAILY_GEN_ARGS and read by src/daily/generator/dailyGen.report.test.ts.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vitest = path.join(root, 'node_modules', 'vitest', 'vitest.mjs');

const result = spawnSync(
  process.execPath,
  [vitest, '--run', 'src/daily/generator/dailyGen.report.test.ts', '--reporter=default'],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, DAILY_GEN_ARGS: JSON.stringify(process.argv.slice(2)) },
  },
);
process.exit(result.status ?? 1);
