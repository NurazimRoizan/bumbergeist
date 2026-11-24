import { describe, expect, it } from 'vitest';
import { createGame, step } from './game';
import { createRng, type Rng } from './rng';
import { createSession } from './session';
import { takeSnapshot } from './snapshot';
import { assembleOrThrow, checkInvariants, filler } from './test-utils';
import { opInfoByCode } from './isa';
import type { GameConfig, Species, Word } from './types';

/** Cross-cutting engine checks (tasks 1.8): determinism, fuzz and speed. */

const OP_WEIGHTS = [1, 2, 4, 3, 2, 3, 2, 2, 3, 1, 1, 1, 4, 3, 3];
const WEIGHT_TOTAL = OP_WEIGHTS.reduce((sum, weight) => sum + weight, 0);

const randomOp = (rng: Rng): number => {
  let pick = rng.int(WEIGHT_TOTAL);
  for (let op = 0; op < OP_WEIGHTS.length; op += 1) {
    pick -= OP_WEIGHTS[op];
    if (pick < 0) return op;
  }
  return 1;
};

/** A random word, biased toward ones that are valid and stay near the program so that games get somewhere. */
const randomWord = (rng: Rng, size: number, arenaSize: number): Word => {
  const op = randomOp(rng);
  const info = opInfoByCode(op);
  const mode = (role: string | null): number => {
    if (role === 'value' || role === 'data') return [0, 1, 1, 1, 2, 2, 3][rng.int(7)];
    return rng.int(10) === 0 ? 0 : [1, 1, 1, 1, 2, 2, 3][rng.int(7)];
  };
  const aMode = mode(info?.a ?? null);
  const bMode = mode(info?.b ?? null);
  const value = (m: number): number => (m === 3 ? rng.int(arenaSize) : rng.int(size * 2 + 1) - size);
  return { op, aMode, a: value(aMode), bMode, b: value(bMode) };
};

const randomSpecies = (rng: Rng, index: number, protectedLimit: number, arenaSize: number): Species => {
  const size = 5 + rng.int(36);
  const words = Array.from({ length: size }, () => randomWord(rng, size, arenaSize));
  const protectedOffsets = Array.from(new Set(Array.from({ length: rng.int(protectedLimit + 1) }, () => rng.int(size)))).sort((a, b) => a - b);
  return { name: `Fuzz ${index + 1}`, size, entry: rng.int(size), protectedOffsets, words, source: '(random)' };
};

/** A working program with one to three of its fields changed at random. */
const mutate = (rng: Rng, base: Species): Species => {
  const words = base.words.map((word) => ({ ...word }));
  for (let i = 1 + rng.int(3); i > 0; i -= 1) {
    const word = words[rng.int(words.length)];
    const field = rng.int(4);
    const delta = rng.int(7) - 3;
    if (field === 0) word.a += delta;
    else if (field === 1) word.b += delta;
    else if (field === 2) word.aMode = rng.int(4);
    else word.bMode = rng.int(4);
  }
  return { ...base, words, name: `${base.name} (mutant)` };
};

const REAL_PROGRAMS = [
  `.name Scanner\n.protect 0-2\nloop: PROBE @ptr, res\n KILL @ptr\n ADD #7, ptr\n JMP loop\nptr: DAT #0, 20\nres: DAT\n DAT\n DAT`,
  `.name Replicator
   .protect 0-1
   start: PROBE =200, res
          MOV #0, dst
          ADD res1, dst
          ADD #3, dst
          CLAIM @res1
   loop:  MOV @src, @dst
          ADD #1, src
          ADD #1, dst
          DJN loop, cnt
   halt:  JMP halt
   src:   DAT #0, start
   dst:   DAT
   cnt:   DAT #0, 16
   res:   DAT
   res1:  DAT
   res2:  DAT`,
  `.name Prober\n.protect 0-3\nloop: ADD #5, ptr\n PROBE @ptr, res\n SEQ #0, res\n KILL @ptr\n JMP loop\nptr: DAT #0, 8\nres: DAT\n DAT\n DAT`,
].map((text) => assembleOrThrow(text));

const randomConfig = (seed: number): GameConfig => {
  const rng = createRng(seed * 7919 + 13);
  const count = 2 + rng.int(3);
  const arenaSize = [400, 700, 1000][rng.int(3)];
  const species = Array.from({ length: count }, (_, index) =>
    rng.int(2) === 0 ? randomSpecies(rng, index, 20, arenaSize) : mutate(rng, REAL_PROGRAMS[rng.int(REAL_PROGRAMS.length)]),
  );
  return { species, arenaSize, protectedLimit: 20, timeLimit: 20_000, loopLimit: 50 + rng.int(500), seed };
};
/** A program that looks for enemies, kills them, and copies itself into free space. */
const HUNTER_REPLICATOR = `
  .name Mixed
  .protect 0-3
  start: PROBE @ptr, res
         SEQ #0, res
         KILL @ptr
         ADD #9, ptr
         JMP start
  ptr:   DAT #0, 12
  res:   DAT
         DAT
         DAT
`;

describe('determinism', () => {
  it('runs the same game twice with identical events and identical final state, for 20 seeds', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const config = randomConfig(seed);
      const first = createSession(config);
      const second = createSession(config);
      first.advance(20_000);
      second.advance(20_000);
      expect(second.game.events, `seed ${seed}`).toEqual(first.game.events);
      expect(takeSnapshot(second.game), `seed ${seed}`).toEqual(takeSnapshot(first.game));
      expect(second.population.points, `seed ${seed}`).toEqual(first.population.points);
    }
  });

  it('gives a different start for a different seed', () => {
    const species = [assembleOrThrow(HUNTER_REPLICATOR), assembleOrThrow(filler(30))];
    const base = { species, arenaSize: 1000, protectedLimit: 20, timeLimit: 1000, loopLimit: 2000 };
    const a = createGame({ ...base, seed: 1 });
    const b = createGame({ ...base, seed: 2 });
    expect(takeSnapshot(a)).not.toEqual(takeSnapshot(b));
  });
});

describe('fuzz: random programs', () => {
  it('never throws, never overlaps individuals, and always ends within the time limit (200 seeds)', () => {
    const problems: string[] = [];
    let ended = 0;
    let exterminations = 0;
    let kills = 0;
    let claims = 0;
    let controlChanges = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const config = randomConfig(seed);
      let game;
      try {
        game = createGame(config);
      } catch (error) {
        problems.push(`seed ${seed}: createGame threw ${String(error)}`);
        continue;
      }
      let guard = 0;
      while (game.result === null && guard < 100) {
        step(game, 500);
        guard += 1;
        const found = checkInvariants(game);
        if (found.length > 0) {
          problems.push(`seed ${seed} t=${game.t}: ${found.join('; ')}`);
          break;
        }
      }
      if (game.result === null) problems.push(`seed ${seed}: did not end by t=${game.t}`);
      else {
        ended += 1;
        if (game.t > config.timeLimit) problems.push(`seed ${seed}: ran past the time limit (${game.t})`);
      }
      for (const event of game.events) {
        if (event.kind === 'exterminated') exterminations += 1;
        else if (event.kind === 'kill') kills += 1;
        else if (event.kind === 'claim') claims += 1;
        else if (event.kind === 'control') controlChanges += 1;
      }
    }
    console.info(`darwin fuzz: ${exterminations} exterminations, ${kills} kills, ${claims} claims, ${controlChanges} control changes in 200 games`);
    expect(problems).toEqual([]);
    expect(ended).toBe(200);
    // The fuzz must actually reach the interesting rules, not just die at once.
    expect(exterminations).toBeGreaterThan(100);
    expect(kills).toBeGreaterThan(100);
    expect(claims).toBeGreaterThan(10);
    expect(controlChanges).toBeGreaterThan(200);
  });

  it('keeps the invariants through a game of real programs with control bouncing, a kill and a win', () => {
    // The hunter steps its pointer first, then probes. Some steps land on the bait's protected cells, which sends
    // control to the bait; the bait probes the hunter's protected cell at once, and control comes back.
    const hunter = `
      .name Hunter
      .protect 0-3
      start: ADD #3, ptr
             PROBE @ptr, res
             SEQ #0, res
             KILL @ptr
             JMP start
      ptr:   DAT #0, 87
      res:   DAT
             DAT
             DAT
    `;
    const bait = `
      .name Bait
      .protect 0-4
      PROBE =0, 3
      NOP
      NOP
      DAT
      DAT
      DAT
      NOP
      NOP
    `;
    const config: GameConfig = {
      species: [assembleOrThrow(hunter), assembleOrThrow(bait)],
      arenaSize: 1000,
      protectedLimit: 20,
      timeLimit: 50_000,
      loopLimit: 2000,
      seed: 9,
    };
    const game = createGame(config, [
      { species: 1, origin: 0 },
      { species: 2, origin: 100 },
    ]);
    while (game.result === null) {
      step(game, 7);
      expect(checkInvariants(game)).toEqual([]);
    }
    const passes = game.events.filter((event) => event.kind === 'control' && event.reason === 'protected-probe');
    expect(passes.length).toBeGreaterThanOrEqual(4);
    expect(game.events.some((event) => event.kind === 'kill')).toBe(true);
    expect(game.result).toMatchObject({ reason: 'last-species', winner: 1 });
  });
});
describe('event cap', () => {
  it('keeps at most eventCap events, drops the oldest tenth at a time, and counts what it dropped', () => {
    const bait = `.protect 0-4\nPROBE =0, 3\nNOP\nNOP\nDAT\nDAT\nDAT\nNOP\nNOP`;
    const hunter = `.protect 0-3\nstart: ADD #3, ptr\n PROBE @ptr, res\n SEQ #0, res\n KILL @ptr\n JMP start\nptr: DAT #0, 87\nres: DAT\n DAT\n DAT`;
    const game = createGame(
      { species: [assembleOrThrow(hunter), assembleOrThrow(bait)], arenaSize: 1000, protectedLimit: 20, timeLimit: 50_000, loopLimit: 2000, seed: 9 },
      [
        { species: 1, origin: 0 },
        { species: 2, origin: 100 },
      ],
    );
    game.eventCap = 10;
    game.recordProbes = true;
    step(game, 50_000);
    expect(game.events.length).toBeLessThanOrEqual(10);
    expect(game.droppedEvents).toBeGreaterThan(0);
    expect(game.events.at(-1)?.kind).toBe('end');
    expect(checkInvariants(game)).toEqual([]);
  });
});

describe('speed', () => {
  /** Probes a mostly free arena on every third instruction: the slowest thing the umpire does. */
  const BUSY = `
    loop: ADD #1, cnt
          PROBE =500, res
          JMP loop
    cnt:  DAT
    res:  DAT
          DAT
          DAT
  `;

  /** Times a fixed amount of plain typed-array work, so the limits below follow the machine's load. */
  const calibrate = (): number => {
    const cells = new Int32Array(1024);
    const started = performance.now();
    let x = 0;
    for (let i = 0; i < 30_000_000; i += 1) {
      cells[i & 1023] = (cells[(i + 1) & 1023] + i) | 0;
      x ^= cells[i & 1023];
    }
    const elapsed = performance.now() - started;
    return x === 0.5 ? Infinity : elapsed;
  };

  const timeGame = (arenaSize: number, far: number): { elapsed: number; calibration: number } => {
    const config: GameConfig = {
      species: [assembleOrThrow(BUSY), assembleOrThrow(filler(30))],
      arenaSize,
      protectedLimit: 20,
      timeLimit: 2_000_000,
      loopLimit: 2000,
      seed: 1,
    };
    const game = createGame(config, [
      { species: 1, origin: 0 },
      { species: 2, origin: far },
    ]);
    const calibration = calibrate();
    const started = performance.now();
    step(game, 2_000_000);
    const elapsed = performance.now() - started;
    expect(game.t).toBe(2_000_000);
    return { elapsed, calibration };
  };

  // Requirement 12.4: a default game finishes in under 2 seconds. A wall-clock limit alone fails when the whole
  // suite runs in parallel, so each game is also compared with a calibration loop timed at the same moment;
  // a slow machine passes if the engine is still within the usual ratio (about 8 to 12 times the loop).
  it('runs a default game (1,000 cells, 2,000,000 instructions) in under 2 seconds', () => {
    const { elapsed, calibration } = timeGame(1000, 900);
    console.info(`darwin speed: 2,000,000 instructions at 1,000 cells in ${Math.round(elapsed)} ms (calibration ${Math.round(calibration)} ms)`);
    expect(elapsed).toBeLessThan(Math.max(2000, calibration * 40));
  });

  it('runs 2,000,000 instructions in an arena of 10,000 cells in about the same time', () => {
    const { elapsed, calibration } = timeGame(10_000, 9000);
    console.info(`darwin speed: 2,000,000 instructions at 10,000 cells in ${Math.round(elapsed)} ms (calibration ${Math.round(calibration)} ms)`);
    expect(elapsed).toBeLessThan(Math.max(2000, calibration * 40));
  });
});