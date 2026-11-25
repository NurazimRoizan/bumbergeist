import { blameBlock, BLOCK_NAMES, compile, findBlock, missionStars, outcomeOf, placeIndividuals, sizeCap, violationText } from '../../core/darwin';
import type { Brain, Game, GameConfig, GameEvent, Mission, MissionOutcome, Stars } from '../../core/darwin';

/**
 * Pure helpers of the Play area (spec `darwin-playable`, requirements 1.1, 4.4, 5.4): whether the game in the arena
 * is still the one the player would start now, the numbers of the result strip, and the plain sentence that says
 * how a mission went.
 */

/** True when two configs play the same game (same programs, names and rules). */
export const sameGame = (a: GameConfig, b: GameConfig): boolean =>
  a.arenaSize === b.arenaSize &&
  a.protectedLimit === b.protectedLimit &&
  a.timeLimit === b.timeLimit &&
  a.loopLimit === b.loopLimit &&
  a.seed === b.seed &&
  a.species.length === b.species.length &&
  a.species.every((species, index) => species.source === b.species[index].source && species.name === b.species[index].name);

export interface SideNumbers {
  readonly name: string;
  readonly cells: number;
  readonly alive: number;
  readonly copies: number;
  readonly removedEnemies: number;
  readonly out: boolean;
}

/** How many individuals of each species the game started with (copies are counted on top of these). */
export const startersOf = (config: GameConfig): number[] => {
  const counts = config.species.map(() => 0);
  for (const placement of placeIndividuals(config)) counts[placement.species - 1] += 1;
  return counts;
};

/** The result strip: one entry per species, read straight from the game. */
export const sideNumbers = (game: Game, starters: readonly number[]): SideNumbers[] =>
  game.species.map((runtime, index) => ({
    name: runtime.def.name,
    cells: runtime.stats.cells,
    alive: runtime.stats.alive,
    copies: Math.max(0, runtime.stats.created - (starters[index] ?? 0)),
    removedEnemies: runtime.stats.killsMade,
    out: runtime.stats.alive === 0,
  }));

export interface MissionVerdict {
  readonly stars: Stars;
  /** Which of the three star lines were met. */
  readonly met: readonly [boolean, boolean, boolean];
  /** What happened, in short lines (spec darwin-game-shell 6.7): one idea each. */
  readonly lines: readonly string[];
  /** The same lines as one text. */
  readonly sentence: string;
  readonly outcome: MissionOutcome;
}

const n = (value: number): string => value.toLocaleString('en-US');

/** How a finished mission game went, in the player's words (requirement 4.4: failing says why). */
export const missionVerdict = (mission: Mission, game: Game): MissionVerdict => {
  const outcome = outcomeOf(game);
  const stars = missionStars(mission, outcome, game.config.species[0]?.size ?? 0);
  const met: [boolean, boolean, boolean] = [stars >= 1, stars >= 2, stars >= 3];
  const removed = game.species[0]?.stats.exterminated ?? null;
  const lines: string[] = [];
  if (removed !== null) {
    lines.push(`The umpire removed your creature at instruction ${n(game.t)}.`, `It ${violationText(removed)}.`);
  } else if (outcome.winner === 1) {
    const copies = outcome.player.copies;
    lines.push(`You won at instruction ${n(outcome.t)}.`, `${n(outcome.player.cells)} cells, ${copies === 0 ? 'no copies' : copies === 1 ? '1 copy' : `${n(copies)} copies`}.`);
  } else if (outcome.winner === 2) {
    lines.push(`${mission.opponentName} removed all your creatures at instruction ${n(outcome.t)}.`);
  } else if (outcome.player.alive > 0) {
    lines.push('Time ran out with your creature still alive.', `It held ${n(outcome.player.cells)} cells.`);
  } else {
    lines.push('Nobody was left at the end.');
  }
  if (stars === 1 || stars === 2) lines.push(`Next star: ${mission.starText[stars]}`);
  if (stars === 0) lines.push(`Hint: ${mission.hint}`);
  return { stars, met, lines, sentence: lines.join(' '), outcome };
};

/** Numbers of four digits or more with their thousands separators ("1038" becomes "1,038"), for text from the engine. */
export const groupNumbers = (text: string): string => text.replace(/\d{4,}/g, (digits) => Number(digits).toLocaleString('en-US'));

/** "2 of 3 stars", for screen readers; the stars themselves are drawn. */
export const starsLabel = (stars: number): string => `${stars} of 3 stars`;

export interface Blame {
  readonly blockId: string | null;
  /** The block's name, or null when the rule was broken outside any block (its plumbing or data). */
  readonly blockName: string | null;
  /** "Your Copy yourself block stopped the creature: it wrote into ...". */
  readonly sentence: string;
}

/**
 * Which of the player's blocks got species 1 removed (requirement 5.3), or null when it was not removed or the game
 * is not this brain's (the text in the game must be what the brain compiles to for the game's rules).
 */
export const blameInGame = (game: Game, brain: Brain): Blame | null => {
  const compiled = compile(brain, { protectedLimit: game.config.protectedLimit, sizeCap: sizeCap(game.config.arenaSize) });
  if (!compiled.ok || compiled.text !== game.config.species[0]?.source) return null;
  const blamed = blameBlock(game, 1, compiled.map);
  if (blamed === null) return null;
  const block = blamed.blockId === null ? null : findBlock(brain, blamed.blockId);
  const blockName = block === null ? null : (BLOCK_NAMES[block.kind] ?? null);
  const why = violationText(blamed.violation);
  return {
    blockId: block === null ? null : block.id,
    blockName,
    sentence: blockName === null ? `The umpire removed your creature: it ${why}.` : `Your "${blockName}" block got the creature removed: it ${why}.`,
  };
};

/** A piece of an event sentence: plain words, or a side (shown with its colour swatch). */
export type EventPart = string | { readonly side: number };

/**
 * An event in the game's words (requirement 5.2, spec darwin-game-shell 6.6) as pieces, so the log can put each side's
 * colour swatch before its name. `friendlyEventText` joins the same pieces back into one line.
 */
export const eventParts = (game: Game, event: GameEvent): readonly EventPart[] => {
  const sideOf = (id: number | null): EventPart => (id === null || game.individualSpecies[id] === undefined ? 'nobody' : { side: game.individualSpecies[id] });
  const side = (species: number): EventPart => ({ side: species });
  switch (event.kind) {
    case 'probe':
      return [side(event.species), ` looked at cell ${n(event.loc)} and saw `, event.hisno === 0 ? 'empty space' : event.hisno === event.species ? 'a friend' : side(event.hisno), '.'];
    case 'kill':
      return event.victim === event.individual
        ? ['a ', side(event.species), ` at cell ${n(event.loc)} removed itself.`]
        : event.victimSpecies === event.species
          ? ['a ', side(event.species), ` removed one of its own at cell ${n(event.loc)}.`]
          : [side(event.species), ' removed a ', side(event.victimSpecies), ` at cell ${n(event.loc)}.`];
    case 'claim':
      return [side(event.species), ` made a copy at cell ${n(event.origin)}.`];
    case 'control':
      if (event.reason === 'start') return [sideOf(event.to), ' moves first.'];
      if (event.reason === 'protected-probe') return ['someone looked at a hidden cell, so the turn passed to ', sideOf(event.to), '.'];
      return ['the turn passed to ', sideOf(event.to), '.'];
    case 'exterminated':
      return ['the umpire removed every ', side(event.species), `: it ${violationText(event.violation)}.`];
    case 'end':
      return event.result.winner === 'draw' ? ['the game ended in a draw.'] : [side(event.result.winner), ' won.'];
  }
};

/** An event in the game's words, in one line. It starts with the plain instruction number, like the machine log. */
export const friendlyEventText = (game: Game, event: GameEvent): string => {
  const name = (species: number): string => game.species[species - 1]?.def.name ?? `Creature ${species}`;
  return `${event.t}: ${eventParts(game, event)
    .map((part) => (typeof part === 'string' ? part : name(part.side)))
    .join('')}`;
};