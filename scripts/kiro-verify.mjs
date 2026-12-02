// Run by the Kiro "Stop" hook (.kiro/hooks/verify-before-done.json): the agent may not finish a turn while a
// rule of this project is broken. If a check fails, this prints {"decision":"block","reason":...} and Kiro starts
// another turn with that reason; if everything passes (or nothing changed since the last pass) it exits quietly.
//
// Checks, in order (fast to slow):
//   1. src/core/ imports no React, Three.js, R3F, Zustand or animejs (the rule in .kiro/steering/structure.md)
//   2. the TypeScript build type-checks (tsc -b, strict, no `any` leaks through the config)
//   3. the engine, theme contrast (WCAG AA) and spacing-contract tests
//
//   node scripts/kiro-verify.mjs          Run it by hand any time; exit code 0 = pass.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Kept inside .git so it is never committed and .gitignore needs no entry under .kiro.
const STATE_FILE = '.git/kiro-verify-state.json';
const MAX_FAILED_TURNS = 3;
const FORBIDDEN = /from\s+['"](react|react-dom|three|@react-three\/[^'"]+|zustand|animejs)(\/[^'"]*)?['"]|require\(\s*['"](react|three|zustand|animejs)['"]\s*\)/;

const walk = (dir, out = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
};

/** A fingerprint of everything the checks look at, so a turn that changed nothing costs nothing. */
const signature = () => {
  const hash = createHash('sha1');
  for (const file of [...walk('src'), ...walk('scripts'), 'package.json', 'tsconfig.app.json', 'tsconfig.node.json'].filter(existsSync).sort()) {
    const s = statSync(file);
    hash.update(`${file}:${s.size}:${Math.floor(s.mtimeMs)}\n`);
  }
  return hash.digest('hex');
};

const readState = () => {
  try {
    return JSON.parse(readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return { signature: '', ok: false, failedTurns: 0 };
  }
};
const writeState = (state) => {
  try {
    writeFileSync(STATE_FILE, JSON.stringify(state));
  } catch {
    // No .git folder (a zip download, say): skip the cache, the checks still run every time.
  }
};

const run = (command, args) => spawnSync(command, args, { encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 20 * 1024 * 1024 });
const tail = (text, lines = 25) => text.trim().split('\n').slice(-lines).join('\n');

const failures = [];

// 1. src/core stays framework-free.
const offenders = walk('src/core')
  .filter((file) => /\.(ts|tsx)$/.test(file))
  .flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .map((line, index) => ({ file, line: index + 1, text: line }))
      .filter(({ text }) => FORBIDDEN.test(text)),
  );
if (offenders.length > 0) {
  failures.push(
    `src/core/ must stay pure TypeScript (no React, Three.js, R3F, Zustand or animejs). Remove these imports:\n${offenders
      .slice(0, 10)
      .map((o) => `  ${o.file}:${o.line}  ${o.text.trim()}`)
      .join('\n')}`,
  );
}

const state = readState();
const now = signature();
if (failures.length === 0 && state.ok && state.signature === now) process.exit(0);

// 2. The build type-checks.
if (failures.length === 0) {
  const tsc = run('npx', ['tsc', '-b']);
  if (tsc.status !== 0) failures.push(`TypeScript does not compile (npx tsc -b):\n${tail(tsc.stdout + tsc.stderr)}`);
}

// 3. The tests that guard the engine, the palettes and the CSS spacing.
if (failures.length === 0) {
  const tests = run('npx', ['vitest', '--run', 'src/core', 'src/ui/theme', 'src/ui/spacingContract.test.ts']);
  if (tests.status !== 0) failures.push(`Tests are failing (npx vitest --run src/core src/ui/theme src/ui/spacingContract.test.ts):\n${tail(tests.stdout + tests.stderr, 40)}`);
}

if (failures.length === 0) {
  writeState({ signature: signature(), ok: true, failedTurns: 0 });
  process.exit(0);
}

const failedTurns = (state.failedTurns ?? 0) + 1;
if (failedTurns > MAX_FAILED_TURNS) {
  // Do not loop forever: after a few tries, stop and let the person look.
  writeState({ signature: now, ok: false, failedTurns: 0 });
  console.log(JSON.stringify({ decision: 'approve', reason: `Verification still failing after ${MAX_FAILED_TURNS} tries; stopping so a person can look.\n${failures.join('\n\n')}` }));
  process.exit(0);
}
writeState({ signature: now, ok: false, failedTurns });
console.log(JSON.stringify({ decision: 'block', reason: `Do not finish yet. A project check failed (try ${failedTurns} of ${MAX_FAILED_TURNS}). Fix it, then finish.\n\n${failures.join('\n\n')}` }));
process.exit(0);
