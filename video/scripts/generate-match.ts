/**
 * Runs a real Darwin 1961 match with the game's own engine and writes the frames the video draws.
 * Usage: npm run gen [-- seed arenaSize]. Output: src/data/match.json (committed, so renders need no engine).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createSession, assemblePreset, type GameConfig, type GameEvent, type PresetId } from '../../src/core/darwin/index';

const SEED = Number(process.argv[2] ?? 1);
const ARENA = Number(process.argv[3] ?? 400);
const KEYFRAMES = 300;
const LIMIT = 20;
const FIRST: PresetId = 'hunter';
const SECOND: PresetId = 'replicator';

const species = (id: PresetId) => {
  const result = assemblePreset(id, LIMIT, ARENA);
  if (!result.ok) throw new Error(`${id}: ${JSON.stringify(result.errors)}`);
  return result.species;
};

const a = species(FIRST);
const b = species(SECOND);
const config: GameConfig = { species: [a, b], arenaSize: ARENA, protectedLimit: LIMIT, timeLimit: 200_000, loopLimit: 2000, seed: SEED };
const session = createSession(config);
const game = session.game;
game.recordProbes = true;

// First pass: find how long the game really lasts.
const probe = createSession(config);
probe.advance(config.timeLimit);
const total = probe.game.t;

interface Key {
  t: number;
  /** One digit per cell: 0 free, 1 or 2 the species, 3 a dead creature's leftovers. */
  cells: string;
  cellsBySpecies: [number, number];
  /** Origin of the individual in control and its species. */
  control: [number, number] | null;
  pc: number;
}

const keys: Key[] = [];
const snap = (): void => {
  let cells = '';
  for (let i = 0; i < ARENA; i += 1) {
    const sp = game.arena.ownerSpecies[i];
    cells += sp !== 0 ? String(sp) : game.arena.op[i] !== 0 || game.arena.a[i] !== 0 || game.arena.b[i] !== 0 ? '3' : '0';
  }
  const cur = game.current;
  keys.push({
    t: game.t,
    cells,
    cellsBySpecies: [game.species[0].stats.cells, game.species[1].stats.cells],
    control: cur === null ? null : [cur.origin, cur.species],
    pc: game.pc,
  });
};

snap();
for (let k = 1; k <= KEYFRAMES; k += 1) {
  session.advance(Math.max(1, Math.floor((total * k) / KEYFRAMES) - game.t));
  snap();
  if (game.result !== null) break;
}

const events = game.events
  .filter((e: GameEvent) => e.kind === 'kill' || e.kind === 'claim' || e.kind === 'probe')
  .map((e: GameEvent) => {
    if (e.kind === 'kill') return { t: e.t, k: 'kill', s: e.species, loc: e.loc };
    if (e.kind === 'claim') return { t: e.t, k: 'claim', s: e.species, loc: e.origin };
    if (e.kind === 'probe') return { t: e.t, k: 'probe', s: e.species, loc: e.loc };
    return null;
  });

// Probes are many: keep a sparse sample so the file stays small.
const kept = events.filter((e) => e !== null && (e.k !== 'probe' || e.t % 7 === 0));

const out = {
  seed: SEED,
  arena: ARENA,
  names: [a.name, b.name],
  sizes: [a.size, b.size],
  total: game.t,
  winner: game.result?.winner ?? null,
  reason: game.result?.reason ?? null,
  kills: game.species.map((s) => s.stats.killsMade),
  keys,
  events: kept,
};

mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/data/match.json', import.meta.url), JSON.stringify(out));
console.log(
  `seed ${SEED} arena ${ARENA}: ${a.name}(${a.size}) vs ${b.name}(${b.size}) winner ${String(out.winner)} (${out.reason}) t=${out.total} kills=${out.kills} keys=${keys.length} events=${kept.length}`,
);
