// Applies the output of src/campaign/lab/migrate.report.test.ts to src/campaign/levels.ts (peek-from-head spec, D5).
// Usage: node scripts/apply-migration.mjs .migrate-1.log .migrate-2.log ...
// It reads the `@@LEVEL {json}` lines, and rewrites, per level, the enemy start cell and facing, the player patience, the
// start belt, the solution, the par and the star goal's round. Names, blurbs, hints and flags are left alone.
import fs from 'node:fs';

const NON_DIRECTIONAL = new Set(['BONK_HAMMER', 'SHELL_HIDE', 'PEEK_SPIN', 'BOOT_CHASE']);
const entry = (x) => (NON_DIRECTIONAL.has(x.type) ? `e('${x.type}')` : `e('${x.type}', '${x.direction}')`);
const belt = (b) => `[${b.map(entry).join(', ')}]`;

const found = new Map();
for (const file of process.argv.slice(2)) {
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const at = line.indexOf('@@LEVEL ');
    if (at >= 0) {
      const p = JSON.parse(line.slice(at + 8));
      found.set(p.id, p);
    }
    if (line.includes('@@FAILED')) console.log(line.slice(0, 600));
  }
}

const path = 'src/campaign/levels.ts';
const raw = fs.readFileSync(path, 'utf8');
const crlf = raw.includes('\r\n');
let text = raw.replace(/\r\n/g, '\n');

const DEFAULT = "[e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER'), e('CLONE_EGG', 'RIGHT')]";
const PEEK_BONK = "[e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER')]";

for (const [id, p] of found) {
  const start = text.indexOf(`id: '${id}'`);
  if (start < 0) throw new Error(`level ${id} not found`);
  const next = text.indexOf('\n  {\n    id:', start);
  const end = next < 0 ? text.indexOf('\n];', start) : next;
  let block = text.slice(start, end);
  const sub = (re, to, what) => {
    if (!re.test(block)) throw new Error(`${id}: ${what} not found`);
    block = block.replace(re, to);
  };
  sub(/enemyHead: \d+, enemyFacing: '[A-Z]+'/, `enemyHead: ${p.match.enemyHead}, enemyFacing: '${p.match.enemyFacing}'`, 'enemy cell');
  if (p.enemyKey) sub(/enemyBelt: ENEMY\.\w+/, `enemyBelt: ENEMY.${p.enemyKey}`, 'enemy belt');
  if (p.enemyKey) sub(/playerFacing: '[A-Z]+'/, `playerFacing: '${p.match.playerFacing}'`, 'player facing');
  sub(/playerPatience: \d+/, `playerPatience: ${p.match.playerPatience}`, 'player patience');
  const startText = belt(p.startBelt);
  const startName = startText === DEFAULT ? 'DEFAULT' : startText === PEEK_BONK ? 'PEEK_BONK' : startText;
  sub(/startBelt: (PEEK_BONK|DEFAULT|\[[^\]]*\])/, `startBelt: ${startName}`, 'start belt');
  sub(/solution: \[[^\n]*\],/, `solution: ${belt(p.solution)},`, 'solution');
  sub(/par: \{[^}]*\}/, `par: { rounds: ${p.par.rounds}, beltLength: ${p.par.beltLength}, reason: '${p.par.reason}' }`, 'par');
  if (p.starGoal !== null) sub(/withinRounds: \d+/, `withinRounds: ${p.starGoal.withinRounds}`, 'star goal');
  text = text.slice(0, start) + block + text.slice(end);
}

fs.writeFileSync(path, crlf ? text.replace(/\n/g, '\r\n') : text);
console.log(`applied ${found.size} levels`);
