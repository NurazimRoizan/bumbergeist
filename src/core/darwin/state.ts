import type { GameConfig, GameEvent, GameResult, Species, Violation, Word } from './types';
import { EMPTY_WORD } from './types';

/**
 * The mutable state of one game (design 3). It is a plain data structure so that snapshots, replay and the
 * UI view are easy; every rule lives in `game.ts` and `umpire.ts`, not here.
 */

/** What an individual's last PROBE found (requirement 4.4). */
export interface ProbeRecord {
  readonly loc: number;
  readonly bot: number;
  readonly top: number;
}

/** One live individual. Dead individuals are removed; their ids are never reused. */
export interface Individual {
  readonly id: number;
  /** Species number, 1 to M. */
  readonly species: number;
  readonly origin: number;
  lastProbe: ProbeRecord | null;
}

export interface SpeciesStats {
  /** Individuals alive now. */
  alive: number;
  /** Cells held now. */
  cells: number;
  /** Individuals ever created (the start-up ones count). */
  created: number;
  killsMade: number;
  killsSuffered: number;
  /** Set when the species was exterminated for a rule violation. */
  exterminated: Violation | null;
}

export interface SpeciesRuntime {
  readonly number: number;
  readonly def: Species;
  /** 1 at each protected offset. */
  readonly protectedMask: Uint8Array;
  readonly stats: SpeciesStats;
}

/** The arena in structure-of-arrays form (design 2.1). */
export interface Arena {
  readonly size: number;
  readonly op: Uint8Array;
  readonly aMode: Uint8Array;
  readonly a: Int32Array;
  readonly bMode: Uint8Array;
  readonly b: Int32Array;
  /** Individual id + 1 at each cell of a live individual, 0 if free. */
  readonly owner: Int32Array;
  /** Species number at each cell of a live individual, 0 if free. */
  readonly ownerSpecies: Uint8Array;
}

export interface Game {
  readonly config: GameConfig;
  readonly arena: Arena;
  readonly species: readonly SpeciesRuntime[];
  readonly individuals: Map<number, Individual>;
  /** Origins of the live individuals, sorted ascending: lets a probe find its neighbours without walking cells. */
  readonly blocks: number[];
  /** Species number of every individual ever created, by id (live or dead). Its length is `nextId`. */
  readonly individualSpecies: number[];
  nextId: number;
  /** The individual in control, or null when the game is over. */
  current: Individual | null;
  pc: number;
  /** Instructions executed so far. */
  t: number;
  /** Instructions since control arrived or the last umpire call (the loop limit). */
  sinceCall: number;
  result: GameResult | null;
  events: GameEvent[];
  /** Most events kept; above it the oldest tenth is dropped (design 5). */
  eventCap: number;
  /** How many events were dropped by the cap. */
  droppedEvents: number;
  /** Whether PROBE events are kept in `events` (they are many; off by default, design 5). */
  recordProbes: boolean;
  /** Called for every event, probes included, whether or not it is kept. The view uses it for effects. */
  onEvent: ((event: GameEvent) => void) | null;
}

export const createArena = (size: number): Arena => ({
  size,
  op: new Uint8Array(size),
  aMode: new Uint8Array(size),
  a: new Int32Array(size),
  bMode: new Uint8Array(size),
  b: new Int32Array(size),
  owner: new Int32Array(size),
  ownerSpecies: new Uint8Array(size),
});

export const writeWord = (arena: Arena, cell: number, word: Word): void => {
  arena.op[cell] = word.op;
  arena.aMode[cell] = word.aMode;
  arena.a[cell] = word.a;
  arena.bMode[cell] = word.bMode;
  arena.b[cell] = word.b;
};

/** The word in a cell, as an object (for the log, the inspector and tests). */
export const wordAt = (game: Game, cell: number): Word => ({
  op: game.arena.op[cell],
  aMode: game.arena.aMode[cell],
  a: game.arena.a[cell],
  bMode: game.arena.bMode[cell],
  b: game.arena.b[cell],
});

export const isEmptyCell = (arena: Arena, cell: number): boolean =>
  arena.op[cell] === EMPTY_WORD.op &&
  arena.aMode[cell] === EMPTY_WORD.aMode &&
  arena.a[cell] === 0 &&
  arena.bMode[cell] === EMPTY_WORD.bMode &&
  arena.b[cell] === 0;

/** A free cell that still holds a dead individual's code (a "tombstone", requirement 7.2 and D-J). */
export const isCorpse = (game: Game, cell: number): boolean =>
  game.arena.owner[cell] === 0 && !isEmptyCell(game.arena, cell);

export const emit = (game: Game, event: GameEvent): void => {
  if (event.kind !== 'probe' || game.recordProbes) {
    game.events.push(event);
    if (game.events.length > game.eventCap) {
      const drop = Math.max(1, Math.ceil(game.eventCap / 10));
      game.events.splice(0, drop);
      game.droppedEvents += drop;
    }
  }
  if (game.onEvent !== null) game.onEvent(event);
};

/** Index of the last block whose origin is at or before `cell`, or -1. */
export const lastBlockAtOrBefore = (blocks: readonly number[], cell: number): number => {
  let low = 0;
  let high = blocks.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (blocks[mid] <= cell) {
      found = mid;
      low = mid + 1;
    } else high = mid - 1;
  }
  return found;
};

export const insertBlock = (game: Game, origin: number): void => {
  const index = lastBlockAtOrBefore(game.blocks, origin) + 1;
  game.blocks.splice(index, 0, origin);
};

export const deleteBlock = (game: Game, origin: number): void => {
  const index = lastBlockAtOrBefore(game.blocks, origin);
  if (index >= 0 && game.blocks[index] === origin) game.blocks.splice(index, 1);
};

/** Rebuilds the sorted origins from the individuals (after a restore). */
export const rebuildBlocks = (game: Game): void => {
  game.blocks.length = 0;
  for (const individual of game.individuals.values()) game.blocks.push(individual.origin);
  game.blocks.sort((a, b) => a - b);
};