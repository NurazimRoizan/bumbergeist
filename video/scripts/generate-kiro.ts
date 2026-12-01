/**
 * Counts the specs, tasks and steering files in .kiro/ so the "Built with Kiro" scene shows real numbers.
 * Usage: npm run gen:kiro. Output: src/data/kiro.json.
 * TESTS comes from the last full `npx vitest --run` (all passing); update it when you re-run.
 */
import { mkdirSync, readdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const TESTS = 2372;
const TEST_FILES = 181;

const root = new URL('../../.kiro/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const specsDir = join(root, 'specs');

const specs = readdirSync(specsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => {
    const file = join(specsDir, entry.name, 'tasks.md');
    const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n') : [];
    const boxes = lines.filter((line) => /^\s*- \[[ x]\]/.test(line));
    return { name: entry.name, done: boxes.filter((line) => /^\s*- \[x\]/.test(line)).length, total: boxes.length };
  });

const steering = readdirSync(join(root, 'steering')).filter((name) => name.endsWith('.md'));

const hooksDir = join(root, 'hooks');
const hooks = existsSync(hooksDir)
  ? readdirSync(hooksDir)
      .filter((name) => name.endsWith('.json'))
      .flatMap((name) => (JSON.parse(readFileSync(join(hooksDir, name), 'utf8')) as { hooks: { name: string; trigger: string }[] }).hooks.map((hook) => ({ name: hook.name, trigger: hook.trigger })))
  : [];

const out = {
  specs,
  tasksDone: specs.reduce((sum, spec) => sum + spec.done, 0),
  tasksTotal: specs.reduce((sum, spec) => sum + spec.total, 0),
  steering,
  hooks,
  tests: TESTS,
  testFiles: TEST_FILES,
};

mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/data/kiro.json', import.meta.url), JSON.stringify(out));
console.log(`${specs.length} specs, ${out.tasksDone}/${out.tasksTotal} tasks, steering: ${steering.join(', ')}, hooks: ${hooks.map((h) => `${h.name} (${h.trigger})`).join(', ')}`);
