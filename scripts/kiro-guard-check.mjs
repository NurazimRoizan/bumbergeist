// Checks kiro-guard.mjs against dangerous and harmless commands: node scripts/kiro-guard-check.mjs
import { spawnSync } from 'node:child_process';

const cases = [
  ['git reset --hard HEAD~1', 2],
  ['git push --force origin main', 2],
  ['git push -f origin main', 2],
  ['git push --force-with-lease origin main', 0],
  ['git clean -fd', 2],
  ['git checkout .', 2],
  ['git branch -D feature', 2],
  ['rm -rf src', 2],
  ['Remove-Item -Recurse -Force .\\src', 2],
  ['Remove-Item scripts/_tmp.ts', 0],
  ['git status', 0],
  ['git push origin main', 0],
  ['git checkout -b feature', 0],
  ['npm run build', 0],
  ['npx vitest --run', 0],
];

let failed = 0;
for (const [command, want] of cases) {
  const event = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'execute_pwsh', tool_input: { command } });
  const result = spawnSync(process.execPath, ['scripts/kiro-guard.mjs'], { input: event, encoding: 'utf8' });
  const ok = result.status === want;
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  exit ${result.status} (want ${want})  ${command}`);
}
console.log(failed === 0 ? 'ALL GUARD CASES PASS' : `${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
