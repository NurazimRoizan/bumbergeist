import { rebuildBlocks, type Game, type Individual, type ProbeRecord } from './state';
import type { GameResult, Violation } from './types';

/**
 * Snapshots of a game (design 5). There is no randomness after start-up, so a snapshot only needs the arena
 * words, the individuals, the control state and the counters. Who owns which cell is rebuilt from the individuals.
 */

interface SavedIndividual {
  readonly id: number;
  readonly species: number;
  readonly origin: number;
  readonly lastProbe: ProbeRecord | null;
}

interface SavedStats {
  readonly alive: number;
  readonly cells: number;
  readonly created: number;
  readonly killsMade: number;
  readonly killsSuffered: number;
  readonly exterminated: Violation | null;
}

export interface Snapshot {
  readonly t: number;
  readonly op: Uint8Array;
  readonly aMode: Uint8Array;
  readonly a: Int32Array;
  readonly bMode: Uint8Array;
  readonly b: Int32Array;
  readonly individuals: readonly SavedIndividual[];
  readonly nextId: number;
  readonly currentId: number | null;
  readonly pc: number;
  readonly sinceCall: number;
  readonly result: GameResult | null;
  readonly stats: readonly SavedStats[];
}

export const takeSnapshot = (game: Game): Snapshot => ({
  t: game.t,
  op: game.arena.op.slice(),
  aMode: game.arena.aMode.slice(),
  a: game.arena.a.slice(),
  bMode: game.arena.bMode.slice(),
  b: game.arena.b.slice(),
  individuals: [...game.individuals.values()].map((individual) => ({
    id: individual.id,
    species: individual.species,
    origin: individual.origin,
    lastProbe: individual.lastProbe,
  })),
  nextId: game.nextId,
  currentId: game.current === null ? null : game.current.id,
  pc: game.pc,
  sinceCall: game.sinceCall,
  result: game.result,
  stats: game.species.map((runtime) => ({ ...runtime.stats })),
});

/** Puts a game back to the state of a snapshot, in place. The recorded events are not touched. */
export const restoreSnapshot = (game: Game, snapshot: Snapshot): void => {
  const { arena } = game;
  arena.op.set(snapshot.op);
  arena.aMode.set(snapshot.aMode);
  arena.a.set(snapshot.a);
  arena.bMode.set(snapshot.bMode);
  arena.b.set(snapshot.b);
  arena.owner.fill(0);
  arena.ownerSpecies.fill(0);
  game.individuals.clear();
  for (const saved of snapshot.individuals) {
    const individual: Individual = { id: saved.id, species: saved.species, origin: saved.origin, lastProbe: saved.lastProbe };
    game.individuals.set(individual.id, individual);
    const size = game.species[individual.species - 1].def.size;
    for (let cell = individual.origin; cell < individual.origin + size; cell += 1) {
      arena.owner[cell] = individual.id + 1;
      arena.ownerSpecies[cell] = individual.species;
    }
  }
  rebuildBlocks(game);
  game.nextId = snapshot.nextId;
  // Ids are given out in order, so the ones above the snapshot's are made again, with the same species, on replay.
  game.individualSpecies.length = snapshot.nextId;
  game.current = snapshot.currentId === null ? null : (game.individuals.get(snapshot.currentId) ?? null);
  game.pc = snapshot.pc;
  game.t = snapshot.t;
  game.sinceCall = snapshot.sinceCall;
  game.result = snapshot.result;
  snapshot.stats.forEach((saved, index) => {
    Object.assign(game.species[index].stats, saved);
  });
};
