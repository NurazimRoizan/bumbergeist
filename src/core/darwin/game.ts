import { firstToRun, placeIndividuals, validateConfig, type Placement } from './setup';
import {
  claimAt,
  exterminate,
  fault,
  isFault,
  killAt,
  makeViolation,
  probeCell,
  timeOut,
  type CallOutcome,
} from './umpire';
import {
  createArena,
  emit,
  rebuildBlocks,
  writeWord,
  type Game,
  type Individual,
  type SpeciesRuntime,
} from './state';
import { MODE, OP, OP_NAMES, type GameConfig, type GameEvent, type GameEventKind, type OpName } from './types';

/**
 * The machine (requirement 2 and 5, design 2 and 3): `createGame` builds a game from a config and `step`
 * runs instructions. Rules about the umpire live in `umpire.ts`; this file decodes and executes words.
 */

/** The event cap of a new game (design 5: 50,000, with a note when the oldest are dropped). */
export const DEFAULT_EVENT_CAP = 50_000;

/**
 * Builds a game at instruction 0. Throws a `RangeError` listing the problems if the config is not playable.
 * `placements` replaces the seeded start-up placement (tests and scenarios); it must not overlap or leave the arena.
 */
export const createGame = (config: GameConfig, placements: readonly Placement[] = placeIndividuals(config)): Game => {
  const problems = validateConfig(config);
  if (problems.length > 0) throw new RangeError(problems.join(' '));

  const arena = createArena(config.arenaSize);
  const species: SpeciesRuntime[] = config.species.map((def, index) => {
    const protectedMask = new Uint8Array(def.size);
    for (const offset of def.protectedOffsets) protectedMask[offset] = 1;
    return {
      number: index + 1,
      def,
      protectedMask,
      stats: { alive: 0, cells: 0, created: 0, killsMade: 0, killsSuffered: 0, exterminated: null },
    };
  });
  const game: Game = {
    config,
    arena,
    species,
    individuals: new Map(),
    blocks: [],
    individualSpecies: [],
    nextId: 0,
    current: null,
    pc: 0,
    t: 0,
    sinceCall: 0,
    result: null,
    events: [],
    eventCap: DEFAULT_EVENT_CAP,
    droppedEvents: 0,
    recordProbes: false,
    onEvent: null,
  };

  const byPlacement = new Map<(typeof placements)[number], Individual>();
  for (const placement of placements) {
    const runtime = species[placement.species - 1];
    const individual: Individual = { id: game.nextId, species: placement.species, origin: placement.origin, lastProbe: null };
    game.nextId += 1;
    game.individuals.set(individual.id, individual);
    game.individualSpecies.push(placement.species);
    byPlacement.set(placement, individual);
    for (let offset = 0; offset < runtime.def.size; offset += 1) {
      const cell = placement.origin + offset;
      writeWord(arena, cell, runtime.def.words[offset]);
      arena.owner[cell] = individual.id + 1;
      arena.ownerSpecies[cell] = placement.species;
    }
    runtime.stats.alive += 1;
    runtime.stats.cells += runtime.def.size;
    runtime.stats.created += 1;
  }

  rebuildBlocks(game);
  const first = firstToRun(config, placements);
  const starter = first === null ? undefined : byPlacement.get(first);
  if (starter !== undefined) {
    game.current = starter;
    game.pc = starter.origin + species[starter.species - 1].def.entry;
    emit(game, { t: 0, kind: 'control', from: null, to: starter.id, loc: null, reason: 'start' });
  }
  return game;
};

/** An effective address in the arena, or a fault. */
const inArena = (game: Game, address: number): number => {
  if (address < 0 || address >= game.arena.size) throw fault('address-out-of-arena', `Cell ${address} is outside the arena (0 to ${game.arena.size - 1}).`, address);
  return address;
};

/** The effective address of an operand (design 2.2). An immediate operand has none. */
const effectiveAddress = (game: Game, pc: number, mode: number, n: number): number => {
  switch (mode) {
    case MODE.RELATIVE:
      return inArena(game, pc + n);
    case MODE.INDIRECT: {
      const pointer = inArena(game, pc + n);
      return inArena(game, pointer + game.arena.b[pointer]);
    }
    case MODE.ABSOLUTE:
      return inArena(game, n);
    default:
      throw fault('bad-operand', 'An instruction used a number where it needs a cell.', pc);
  }
};

/**
 * The number an operand stands for: itself if immediate, the absolute address of the cell if it is `&n`,
 * else the `b` field of its cell.
 */
const valueOf = (game: Game, pc: number, mode: number, n: number): number => {
  if (mode === MODE.IMMEDIATE) return n;
  if (mode === MODE.ADDRESS) return inArena(game, pc + n);
  return game.arena.b[effectiveAddress(game, pc, mode, n)];
};

const requireOwn = (game: Game, caller: Individual, cell: number): void => {
  if (game.arena.ownerSpecies[cell] !== caller.species) {
    throw fault('write-outside-own-cells', `Cell ${cell} does not belong to species ${caller.species}.`, cell);
  }
};

const execute = (game: Game, caller: Individual, pc: number): void => {
  const { arena } = game;
  const op = arena.op[pc];
  const aMode = arena.aMode[pc];
  const a = arena.a[pc];
  const bMode = arena.bMode[pc];
  const b = arena.b[pc];
  const next = pc + 1;

  switch (op) {
    case OP.NOP:
      game.pc = next;
      return;
    case OP.MOV: {
      if (aMode === MODE.IMMEDIATE || aMode === MODE.ADDRESS) {
        const number = valueOf(game, pc, aMode, a);
        const target = effectiveAddress(game, pc, bMode, b);
        requireOwn(game, caller, target);
        arena.op[target] = OP.DAT;
        arena.aMode[target] = MODE.IMMEDIATE;
        arena.a[target] = 0;
        arena.bMode[target] = MODE.IMMEDIATE;
        arena.b[target] = number;
      } else {
        const source = effectiveAddress(game, pc, aMode, a);
        const target = effectiveAddress(game, pc, bMode, b);
        requireOwn(game, caller, target);
        arena.op[target] = arena.op[source];
        arena.aMode[target] = arena.aMode[source];
        arena.a[target] = arena.a[source];
        arena.bMode[target] = arena.bMode[source];
        arena.b[target] = arena.b[source];
      }
      game.pc = next;
      return;
    }
    case OP.ADD:
    case OP.SUB: {
      const amount = valueOf(game, pc, aMode, a);
      const target = effectiveAddress(game, pc, bMode, b);
      requireOwn(game, caller, target);
      arena.b[target] = op === OP.ADD ? (arena.b[target] + amount) | 0 : (arena.b[target] - amount) | 0;
      game.pc = next;
      return;
    }
    case OP.JMP:
      game.pc = effectiveAddress(game, pc, aMode, a);
      return;
    case OP.JZ:
    case OP.JNZ: {
      const tested = valueOf(game, pc, bMode, b);
      const jump = op === OP.JZ ? tested === 0 : tested !== 0;
      game.pc = jump ? effectiveAddress(game, pc, aMode, a) : next;
      return;
    }
    case OP.DJN: {
      const target = effectiveAddress(game, pc, bMode, b);
      requireOwn(game, caller, target);
      arena.b[target] = (arena.b[target] - 1) | 0;
      game.pc = arena.b[target] !== 0 ? effectiveAddress(game, pc, aMode, a) : next;
      return;
    }
    case OP.SEQ:
    case OP.SNE:
    case OP.SLT: {
      const left = valueOf(game, pc, aMode, a);
      const right = valueOf(game, pc, bMode, b);
      const skip = op === OP.SEQ ? left === right : op === OP.SNE ? left !== right : left < right;
      game.pc = skip ? pc + 2 : next;
      return;
    }
    case OP.PROBE: {
      const loc = effectiveAddress(game, pc, aMode, a);
      const base = effectiveAddress(game, pc, bMode, b);
      for (let cell = base; cell <= base + 2; cell += 1) {
        if (cell >= arena.size || arena.ownerSpecies[cell] !== caller.species) {
          throw fault('bad-result-cells', `PROBE writes three result cells from ${base}; cell ${cell} is not one of this species' cells.`, cell);
        }
      }
      const found = probeCell(game, caller, loc);
      if (found === null) return;
      arena.b[base] = found.hisno;
      arena.b[base + 1] = found.bot - (base + 1);
      arena.b[base + 2] = found.top - (base + 2);
      caller.lastProbe = { loc, bot: found.bot, top: found.top };
      game.sinceCall = 0;
      if (game.recordProbes || game.onEvent !== null) {
        emit(game, { t: game.t, kind: 'probe', individual: caller.id, species: caller.species, loc, hisno: found.hisno });
      }
      game.pc = next;
      return;
    }
    case OP.KILL:
    case OP.CLAIM: {
      const loc = effectiveAddress(game, pc, aMode, a);
      const outcome: CallOutcome = op === OP.KILL ? killAt(game, caller, loc) : claimAt(game, caller, loc);
      if (outcome === 'continue') game.pc = next;
      return;
    }
    default:
      throw fault('executed-data', 'The cell holds data, not an instruction.', pc);
  }
};

/** Runs one instruction of the individual in control, or ends the game on time-out. */
const runOne = (game: Game): void => {
  const caller = game.current;
  if (caller === null) return;
  if (game.t >= game.config.timeLimit) {
    timeOut(game);
    return;
  }
  const pc = game.pc;
  game.t += 1;
  let opName: OpName | null = null;
  try {
    if (game.sinceCall >= game.config.loopLimit) {
      throw fault('wild-loop', `More than ${game.config.loopLimit} instructions without asking the umpire anything.`);
    }
    const size = game.species[caller.species - 1].def.size;
    if (pc < caller.origin || pc >= caller.origin + size) {
      throw fault('pc-outside-block', `The program counter (${pc}) left the individual's own block (${caller.origin} to ${caller.origin + size - 1}).`, pc);
    }
    game.sinceCall += 1;
    opName = OP_NAMES[game.arena.op[pc]] ?? null;
    execute(game, caller, pc);
  } catch (thrown) {
    if (!isFault(thrown)) throw thrown;
    game.pc = pc;
    exterminate(game, caller.species, makeViolation(game, caller, opName, thrown));
  }
  // The instruction that reaches the time limit ends the game at once, so `step(game, timeLimit)` finishes it.
  if (game.result === null && game.t >= game.config.timeLimit) timeOut(game);
};

export interface StepOptions {
  /** Stop right after the instruction that records one of these events. */
  readonly stopOn?: ReadonlySet<GameEventKind>;
}

export interface StepResult {
  /** Instructions executed by this call. */
  readonly executed: number;
  /** The first event of a kind in `stopOn` that ended the call early, if any. */
  readonly stoppedOn: GameEvent | null;
}

/** Runs up to `count` instructions, stopping early when the game ends or a `stopOn` event happens. */
export const step = (game: Game, count: number, options: StepOptions = {}): StepResult => {
  const startT = game.t;
  const stopOn = options.stopOn;
  while (game.t - startT < count && game.result === null) {
    const before = game.events.length;
    const tBefore = game.t;
    runOne(game);
    if (stopOn !== undefined && game.events.length > before) {
      for (let i = before; i < game.events.length; i += 1) {
        if (stopOn.has(game.events[i].kind)) return { executed: game.t - startT, stoppedOn: game.events[i] };
      }
    }
    if (game.t === tBefore && game.result === null) break;
  }
  return { executed: game.t - startT, stoppedOn: null };
};

export type { Game, GameConfig };
