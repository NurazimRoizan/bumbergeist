import type { Game } from './state';
import type { GameEvent, GameResult, Violation } from './types';
import { violationText } from './umpire';

/** Numbers about a game for the result screen, the population graph and the text alternative (design 5). */

export interface SpeciesSummary {
  readonly number: number;
  readonly name: string;
  readonly cells: number;
  readonly alive: number;
  readonly created: number;
  readonly killsMade: number;
  readonly killsSuffered: number;
  readonly exterminated: Violation | null;
  readonly source: string;
}

export const summarize = (game: Game): SpeciesSummary[] =>
  game.species.map((runtime) => ({
    number: runtime.number,
    name: runtime.def.name,
    cells: runtime.stats.cells,
    alive: runtime.stats.alive,
    created: runtime.stats.created,
    killsMade: runtime.stats.killsMade,
    killsSuffered: runtime.stats.killsSuffered,
    exterminated: runtime.stats.exterminated,
    source: runtime.def.source,
  }));

/** Cells held by each species, in species order. */
export const cellsBySpecies = (game: Game): number[] => game.species.map((runtime) => runtime.stats.cells);

export interface PopulationPoint {
  readonly t: number;
  readonly cells: readonly number[];
}

/**
 * Cells held over time. Points are taken at every multiple of `stride` instructions and once when the game ends,
 * so the log does not depend on how the run was cut into batches.
 */
export interface PopulationLog {
  readonly stride: number;
  readonly points: PopulationPoint[];
}

/** About 1,000 points over a whole game (design 5). */
export const populationStride = (timeLimit: number): number => Math.max(1, Math.floor(timeLimit / 1000));

export const createPopulationLog = (game: Game): PopulationLog => ({
  stride: populationStride(game.config.timeLimit),
  points: [{ t: game.t, cells: cellsBySpecies(game) }],
});

export const samplePopulation = (log: PopulationLog, game: Game): void => {
  const last = log.points[log.points.length - 1];
  if (last !== undefined && last.t === game.t) return;
  log.points.push({ t: game.t, cells: cellsBySpecies(game) });
};

/** The one line that says how a game ended (requirement 6.2). */
export const resultText = (game: Game, result: GameResult = game.result as GameResult): string => {
  const name = (number: number | 'draw'): string => (number === 'draw' ? 'Nobody' : game.species[number - 1].def.name);
  if (result.reason === 'last-species') return `${name(result.winner)} won: it is the only species left, after ${result.t} instructions.`;
  if (result.reason === 'no-individuals') return `A draw: nothing is left, after ${result.t} instructions.`;
  if (result.winner === 'draw') return `Time ran out after ${result.t} instructions with the species holding equal space: a draw.`;
  return `Time ran out after ${result.t} instructions. ${name(result.winner)} won by holding the most cells.`;
};

/** A plain summary of where the game stands, for the live region and the Details panel (requirement 7.8). */
export const summaryText = (game: Game): string => {
  const parts = game.species.map((runtime) => {
    if (runtime.stats.exterminated !== null) {
      return `${runtime.def.name} was removed: it ${violationText(runtime.stats.exterminated)}.`;
    }
    const individuals = runtime.stats.alive === 1 ? '1 individual' : `${runtime.stats.alive} individuals`;
    return `${runtime.def.name} holds ${runtime.stats.cells} cells in ${individuals}.`;
  });
  if (game.result !== null) parts.push(resultText(game, game.result));
  else if (game.current !== null) {
    const holder = game.species[game.current.species - 1].def.name;
    parts.push(`${holder} individual at cell ${game.current.origin} has control.`);
  }
  return parts.join(' ');
};

/** A short plain line for one event, for the event log (requirement 10.5). */
export const eventText = (game: Game, event: GameEvent): string => {
  const name = (species: number): string => game.species[species - 1]?.def.name ?? `Species ${species}`;
  switch (event.kind) {
    case 'probe':
      return `${event.t}: ${name(event.species)} looked at cell ${event.loc}${event.hisno === 0 ? ' (free)' : ` (${name(event.hisno)})`}.`;
    case 'kill':
      return event.victim === event.individual
        ? `${event.t}: ${name(event.species)} at cell ${event.loc} removed itself.`
        : `${event.t}: ${name(event.species)} killed ${name(event.victimSpecies)} at cell ${event.loc}.`;
    case 'claim':
      return `${event.t}: ${name(event.species)} claimed cell ${event.origin} for a copy.`;
    case 'control': {
      const to = game.species.find((runtime) => runtime.number === speciesOfIndividual(game, event.to));
      const holder = to === undefined ? 'An individual' : to.def.name;
      if (event.reason === 'start') return `${event.t}: ${holder} starts with control.`;
      if (event.reason === 'protected-probe') return `${event.t}: a probe hit a protected cell at ${event.loc}, so ${holder} took control.`;
      if (event.reason === 'death') return `${event.t}: the individual in control died; ${holder} took control.`;
      return `${event.t}: after the removal, ${holder} took control.`;
    }
    case 'exterminated':
      return `${event.t}: ${name(event.species)} was removed: it ${violationText(event.violation)}.`;
    case 'end':
      return `${event.t}: ${resultText(game, event.result)}`;
  }
};

/**
 * The species of an individual id, live or dead. Ids are given out in order and never reused, so for a dead one
 * this walks the claim events; the starting individuals are known from the start-up record.
 */
const speciesOfIndividual = (game: Game, id: number): number | null => {
  const live = game.individuals.get(id);
  if (live !== undefined) return live.species;
  for (const event of game.events) if (event.kind === 'claim' && event.child === id) return event.species;
  return game.startSpecies[id] ?? null;
};
