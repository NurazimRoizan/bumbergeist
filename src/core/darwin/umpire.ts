import { deleteBlock, emit, insertBlock, lastBlockAtOrBefore, type Game, type Individual } from './state';
import type { ControlReason, OpName, Violation, ViolationKind } from './types';

/**
 * The umpire (requirement 4 and 5, design 3): probe, kill, claim, control passing, extermination and the
 * end of the game. All of it works on the `Game` state from `state.ts`.
 */

/** A rule broken by the instruction being executed. Thrown inside the machine and caught in `game.ts`. */
export interface Fault {
  readonly kind: ViolationKind;
  readonly address: number | null;
  readonly detail: string;
}

export const fault = (kind: ViolationKind, detail: string, address: number | null = null): Fault => ({ kind, address, detail });

export const isFault = (value: unknown): value is Fault =>
  typeof value === 'object' && value !== null && 'kind' in value && 'detail' in value && 'address' in value;

/** What an umpire call tells the machine to do next. */
export type CallOutcome = 'continue' | 'control-changed';

const speciesSize = (game: Game, speciesNumber: number): number => game.species[speciesNumber - 1].def.size;

/**
 * The largest run of free cells around `loc`, including the occupant of `loc` (design 3.1). `top` is last + 1.
 * Uses the sorted block origins, so it costs a binary search rather than a walk over the free cells.
 */
export const freeLimits = (game: Game, loc: number): { hisno: number; bot: number; top: number } => {
  const { blocks } = game;
  const { ownerSpecies, size } = game.arena;
  const endOf = (origin: number): number => origin + speciesSize(game, ownerSpecies[origin]);
  const index = lastBlockAtOrBefore(blocks, loc);
  const occupied = index >= 0 && loc < endOf(blocks[index]);
  const before = occupied ? index - 1 : index;
  const bot = before >= 0 ? endOf(blocks[before]) : 0;
  const top = index + 1 < blocks.length ? blocks[index + 1] : size;
  return { hisno: occupied ? ownerSpecies[loc] : 0, bot, top };
};
const isProtected = (game: Game, occupant: Individual, loc: number): boolean =>
  game.species[occupant.species - 1].protectedMask[loc - occupant.origin] === 1;

/** Gives control to `to`, at its entry point with its probe record cleared (D123). */
export const passControlTo = (game: Game, to: Individual, from: Individual | null, loc: number | null, reason: ControlReason): void => {
  game.current = to;
  game.pc = to.origin + game.species[to.species - 1].def.entry;
  game.sinceCall = 0;
  to.lastProbe = null;
  emit(game, { t: game.t, kind: 'control', from: from === null ? null : from.id, to: to.id, loc, reason });
};

export const endGame = (game: Game, reason: 'last-species' | 'time-out' | 'no-individuals', winner: number | 'draw'): void => {
  if (game.result !== null) return;
  game.result = { reason, winner, t: game.t };
  game.current = null;
  emit(game, { t: game.t, kind: 'end', result: game.result });
};

/** Ends the game if at most one species has individuals left. */
export const checkEnd = (game: Game): void => {
  if (game.result !== null) return;
  let alive = 0;
  let last = 0;
  for (const runtime of game.species) {
    if (runtime.stats.alive > 0) {
      alive += 1;
      last = runtime.number;
    }
  }
  if (alive === 1) endGame(game, 'last-species', last);
  else if (alive === 0) endGame(game, 'no-individuals', 'draw');
};

/** The time limit was reached: the species holding the most cells wins, equal cells is a draw (D-E). */
export const timeOut = (game: Game): void => {
  let best = -1;
  let winner: number | 'draw' = 'draw';
  for (const runtime of game.species) {
    if (runtime.stats.cells > best) {
      best = runtime.stats.cells;
      winner = runtime.number;
    } else if (runtime.stats.cells === best) {
      winner = 'draw';
    }
  }
  endGame(game, 'time-out', winner);
};

/**
 * Control after the individual in control is gone (D-C): the next live individual of the same species above its
 * origin, else the lowest of that species, else the lowest of any species. If nobody is left the game ends.
 */
export const passControlAfterLoss = (game: Game, lostSpecies: number, lostOrigin: number, reason: ControlReason): void => {
  let above: Individual | null = null;
  let lowestSame: Individual | null = null;
  let lowestAny: Individual | null = null;
  for (const individual of game.individuals.values()) {
    if (lowestAny === null || individual.origin < lowestAny.origin) lowestAny = individual;
    if (individual.species !== lostSpecies) continue;
    if (lowestSame === null || individual.origin < lowestSame.origin) lowestSame = individual;
    if (individual.origin > lostOrigin && (above === null || individual.origin < above.origin)) above = individual;
  }
  const next = above ?? lowestSame ?? lowestAny;
  if (next === null) {
    game.current = null;
    endGame(game, 'no-individuals', 'draw');
    return;
  }
  passControlTo(game, next, null, null, reason);
};

/** Takes an individual out of the game. Its cells become free but keep their words (D-J). */
export const removeIndividual = (game: Game, individual: Individual): void => {
  const { owner, ownerSpecies } = game.arena;
  const size = speciesSize(game, individual.species);
  for (let cell = individual.origin; cell < individual.origin + size; cell += 1) {
    owner[cell] = 0;
    ownerSpecies[cell] = 0;
  }
  game.individuals.delete(individual.id);
  deleteBlock(game, individual.origin);
  const stats = game.species[individual.species - 1].stats;
  stats.alive -= 1;
  stats.cells -= size;
};

/** A rule was broken: remove the whole species, record why, and keep the game going (requirement 5). */
export const exterminate = (game: Game, speciesNumber: number, violation: Violation): void => {
  const runtime = game.species[speciesNumber - 1];
  if (runtime.stats.exterminated !== null) return;
  const hadControl = game.current !== null && game.current.species === speciesNumber;
  const lostOrigin = game.current !== null ? game.current.origin : 0;
  for (const individual of [...game.individuals.values()]) {
    if (individual.species === speciesNumber) removeIndividual(game, individual);
  }
  runtime.stats.exterminated = violation;
  emit(game, { t: game.t, kind: 'exterminated', species: speciesNumber, violation });
  if (hadControl) {
    game.current = null;
    passControlAfterLoss(game, speciesNumber, lostOrigin, 'extermination');
  }
  checkEnd(game);
};

export const makeViolation = (game: Game, caller: Individual, op: OpName | null, found: Fault): Violation => ({
  kind: found.kind,
  individual: caller.id,
  species: caller.species,
  pc: game.pc,
  op,
  address: found.address,
  detail: found.detail,
});

/** A plain-language line for the log, the result screen and the Manual. */
export const violationText = (violation: Violation): string => {
  const where = violation.address === null ? '' : ` at cell ${violation.address}`;
  const base: Record<ViolationKind, string> = {
    'address-out-of-arena': `used a cell outside the arena${where}`,
    'write-outside-own-cells': `wrote into a cell that is not its own species'${where}`,
    'executed-data': `ran an empty or data cell${where}`,
    'pc-outside-block': `ran off the edge of its own block${where}`,
    'kill-without-probe': `tried to kill without probing first${where}`,
    'claim-without-probe': `tried to claim without probing first${where}`,
    'claim-not-free': `claimed space that is not free${where}`,
    'claim-out-of-probed-space': `claimed space outside what its last probe found${where}`,
    'wild-loop': 'ran too long without asking the umpire anything (a wild loop)',
    'bad-operand': `used a number where a cell was needed${where}`,
    'bad-result-cells': `gave PROBE result cells that are not all its own${where}`,
  };
  return base[violation.kind];
};

/** Result of the probe part of PROBE (design 3.1, steps 2 and 3). `null` means control passed. */
export const probeCell = (game: Game, caller: Individual, loc: number): { hisno: number; bot: number; top: number } | null => {
  const occupantId = game.arena.owner[loc] - 1;
  if (occupantId >= 0 && occupantId !== caller.id) {
    const occupant = game.individuals.get(occupantId);
    if (occupant !== undefined && isProtected(game, occupant, loc)) {
      emit(game, { t: game.t, kind: 'probe', individual: caller.id, species: caller.species, loc, hisno: occupant.species });
      passControlTo(game, occupant, caller, loc, 'protected-probe');
      return null;
    }
  }
  return freeLimits(game, loc);
};

/** KILL (design 3.2). Throws a `Fault` if the call is not legal. */
export const killAt = (game: Game, caller: Individual, loc: number): CallOutcome => {
  const record = caller.lastProbe;
  if (record === null || loc < record.bot || loc >= record.top) {
    throw fault('kill-without-probe', 'KILL needs a PROBE of that cell first.', loc);
  }
  game.sinceCall = 0;
  const victimId = game.arena.owner[loc] - 1;
  if (victimId < 0) return 'continue';
  const victim = game.individuals.get(victimId);
  if (victim === undefined) return 'continue';
  removeIndividual(game, victim);
  game.species[caller.species - 1].stats.killsMade += 1;
  game.species[victim.species - 1].stats.killsSuffered += 1;
  emit(game, { t: game.t, kind: 'kill', individual: caller.id, species: caller.species, victim: victim.id, victimSpecies: victim.species, loc });
  if (victim.id === caller.id) {
    game.current = null;
    passControlAfterLoss(game, victim.species, victim.origin, 'death');
    checkEnd(game);
    return 'control-changed';
  }
  checkEnd(game);
  return game.result === null ? 'continue' : 'control-changed';
};

/** CLAIM (design 3.3). Throws a `Fault` if the call is not legal. */
export const claimAt = (game: Game, caller: Individual, origin: number): CallOutcome => {
  const record = caller.lastProbe;
  if (record === null) throw fault('claim-without-probe', 'CLAIM needs a PROBE first.', origin);
  const size = speciesSize(game, caller.species);
  if (origin < record.bot || origin + size > record.top) {
    throw fault('claim-out-of-probed-space', `A block of ${size} cells at ${origin} does not fit in the space the last probe found (${record.bot} to ${record.top - 1}).`, origin);
  }
  const { owner, ownerSpecies } = game.arena;
  for (let cell = origin; cell < origin + size; cell += 1) {
    if (owner[cell] !== 0) throw fault('claim-not-free', `Cell ${cell} is already taken.`, cell);
  }
  const child: Individual = { id: game.nextId, species: caller.species, origin, lastProbe: null };
  game.nextId += 1;
  game.individuals.set(child.id, child);
  game.individualSpecies.push(caller.species);
  insertBlock(game, origin);
  for (let cell = origin; cell < origin + size; cell += 1) {
    owner[cell] = child.id + 1;
    ownerSpecies[cell] = caller.species;
  }
  const stats = game.species[caller.species - 1].stats;
  stats.alive += 1;
  stats.cells += size;
  stats.created += 1;
  game.sinceCall = 0;
  emit(game, { t: game.t, kind: 'claim', individual: caller.id, species: caller.species, child: child.id, origin });
  return 'continue';
};
