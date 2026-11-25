import { assemble } from '../assemble';
import { compile } from '../blocks/compile';
import { presetBrain } from '../blocks/presetBrains';
import { createIdMaker } from '../blocks/types';
import type { BlockKind, Brain } from '../blocks/types';
import { assemblePreset } from '../presets';
import type { PresetId } from '../presets';
import { placeIndividuals } from '../setup';
import type { Game } from '../state';
import { summarize } from '../stats';
import type { GameConfig, Species } from '../types';
import { sizeCap } from '../types';

/**
 * The missions of Darwin (spec `darwin-playable`, requirement 4, design 8). Pure data and pure scoring: a mission
 * fixes the opponent, the rules and the seed, so the same creature always gets the same stars. Nothing is locked
 * (D138): any mission can be played at any time, and every block is always available.
 */

export type Stars = 0 | 1 | 2 | 3;

export type Opponent = { readonly kind: 'preset'; readonly id: PresetId } | { readonly kind: 'brain'; readonly brain: Brain };

export interface MissionRules {
  readonly arenaSize: number;
  readonly protectedLimit: number;
  readonly timeLimit: number;
  readonly loopLimit: number;
  readonly seed: number;
}

/** What a finished (or stopped) mission game is scored on. Species 1 is always the player. */
export interface MissionOutcome {
  /** 1 when the player won, 2 when the opponent won, 'draw', or null while the game is not over. */
  readonly winner: 1 | 2 | 'draw' | null;
  readonly t: number;
  readonly timeLimit: number;
  readonly arenaSize: number;
  readonly player: {
    readonly cells: number;
    readonly alive: number;
    /** Copies made during the game (the start-up individuals are not counted). */
    readonly copies: number;
    readonly killsMade: number;
    readonly killsSuffered: number;
    readonly removed: boolean;
  };
  readonly opponent: { readonly cells: number; readonly alive: number };
}

export interface Mission {
  readonly id: string;
  readonly title: string;
  /** One sentence: what to do. */
  readonly goal: string;
  /** What each star needs, in plain words, from one to three. */
  readonly starText: readonly [string, string, string];
  readonly hint: string;
  /** The blocks worth trying; the shelf marks them. */
  readonly tryBlocks: readonly BlockKind[];
  readonly opponentName: string;
  readonly opponent: Opponent;
  readonly rules: MissionRules;
  readonly stars: (outcome: MissionOutcome) => Stars;
  /** A brain that earns three stars (checked by a test). */
  readonly reference: Brain;
}

const RULES: MissionRules = { arenaSize: 1000, protectedLimit: 20, timeLimit: 200_000, loopLimit: 2000, seed: 1961 };

const make = createIdMaker(1000);

/** A harmless rival for the first missions: it looks around and never attacks. */
export const sleeperBrain = (): Brain => ({ name: 'Sleepy Sam', hide: 0, steps: [{ id: 's1', kind: 'look', step: 9 }] });

const hunterOnly = (step: number, hide: number, name: string): Brain => ({
  name,
  hide,
  steps: [
    { id: make(), kind: 'look', step },
    { id: make(), kind: 'if', when: 'enemy', then: [{ id: make(), kind: 'attack' }] },
  ],
});

const won = (o: MissionOutcome): boolean => o.winner === 1;
const count = (...flags: boolean[]): Stars => flags.filter(Boolean).length as Stars;

export const MISSIONS: readonly Mission[] = [
  {
    id: 'wake-up',
    title: 'Wake up',
    goal: 'Remove every Sleepy Sam from the arena.',
    starText: ['Win.', 'Win before instruction 30,000.', 'Win before instruction 10,000.'],
    hint: 'Look around, then put Attack inside "If it is an enemy". The starter creature already does this: press Play.',
    tryBlocks: ['look', 'if', 'attack'],
    opponentName: 'Sleepy Sam',
    opponent: { kind: 'brain', brain: sleeperBrain() },
    rules: RULES,
    stars: (o) => (won(o) ? count(true, o.t < 30_000, o.t < 10_000) : 0),
    reference: hunterOnly(7, 6, 'Reference'),
  },
  {
    id: 'grow',
    title: 'Grow',
    goal: 'Make copies of yourself. Sleepy Sam will not stop you, and this arena has room to spare.',
    starText: ['Make 1 copy.', 'Make 10 copies.', 'Make 25 copies.'],
    hint: 'Put "Copy yourself" inside "If it is empty". Each copy runs the same brain, so copies make copies.',
    tryBlocks: ['look', 'if', 'copy'],
    opponentName: 'Sleepy Sam',
    opponent: { kind: 'brain', brain: sleeperBrain() },
    // Each side starts in at most half the arena (the start share), so the 2,000-cell arena leaves 1,000 cells free.
    rules: { ...RULES, arenaSize: 2000, timeLimit: 100_000 },
    stars: (o) => count(o.player.copies >= 1, o.player.copies >= 10, o.player.copies >= 25),
    reference: presetBrain('replicator'),
  },
  {
    id: 'family',
    title: 'Look after the family',
    goal: 'Win, make copies, and do not hurt your own.',
    starText: ['Win.', 'Win and make 5 copies.', 'Win, make 5 copies, and lose none of your own.'],
    hint: 'An Attack outside "If it is an enemy" also hits your copies. Check the tips under the brain.',
    tryBlocks: ['if', 'copy', 'attack'],
    opponentName: 'Sleepy Sam',
    opponent: { kind: 'brain', brain: sleeperBrain() },
    rules: RULES,
    stars: (o) => (won(o) ? count(true, o.player.copies >= 5, o.player.copies >= 5 && o.player.killsSuffered === 0) : 0),
    reference: presetBrain('replicator'),
  },
  {
    id: 'hard-shell',
    title: 'Hard shell',
    goal: 'The Hard-shell Virus cannot be hurt. Stay alive until time runs out.',
    starText: ['Still alive at the end.', 'Alive with 30 cells or more.', 'Alive with 60 cells or more.'],
    hint: 'Hidden cells cannot be hurt. Keep your creature small, and hide every cell of it.',
    tryBlocks: ['look', 'wait'],
    opponentName: 'Hard-shell Virus',
    opponent: { kind: 'preset', id: 'virus' },
    rules: { ...RULES, timeLimit: 100_000 },
    stars: (o) => (o.player.alive > 0 && !o.player.removed ? count(true, o.player.cells >= 30, o.player.cells >= 60) : 0),
    reference: { name: 'Reference', hide: 20, steps: [{ id: make(), kind: 'look', step: 7 }] },
  },
  {
    id: 'crack',
    title: 'Crack the shell',
    goal: 'This time the Virus may only hide 5 cells. Remove it.',
    starText: ['Win.', 'Win before instruction 100,000.', 'Win before instruction 30,000.'],
    hint: 'Looking at a hidden cell hands the turn away. Copies help: there are more of you looking.',
    tryBlocks: ['copy', 'attack'],
    opponentName: 'Hard-shell Virus',
    opponent: { kind: 'preset', id: 'virus' },
    rules: { ...RULES, protectedLimit: 5 },
    stars: (o) => (won(o) ? count(true, o.t < 100_000, o.t < 30_000) : 0),
    reference: presetBrain('replicator'),
  },
  {
    id: 'small',
    title: 'Small and quick',
    goal: 'Nobody may hide a cell. Beat the Adaptive Hunter.',
    starText: ['Win.', 'Win with a body of 25 cells or less.', 'Win with a body of 20 cells or less.'],
    hint: 'With no hidden cells, the turn never changes hands until someone is removed, and the smallest creature moves first.',
    tryBlocks: ['look', 'attack'],
    opponentName: 'Adaptive Hunter',
    opponent: { kind: 'preset', id: 'hunter' },
    rules: { ...RULES, protectedLimit: 0 },
    // The body size is not in the outcome; the UI passes it in through `bodySize` (see `missionStars`).
    stars: (o) => (won(o) ? 1 : 0),
    reference: hunterOnly(7, 0, 'Reference'),
  },
  {
    id: 'replicator',
    title: 'Beat the Replicator',
    goal: 'The Replicator copies itself and attacks enemies. Win, and take over the arena.',
    starText: ['Win.', 'Win holding 300 cells or more.', 'Win holding 600 cells or more.'],
    hint: 'Removing the Replicator is the easy part. To hold the arena, copy yourself into the space it leaves.',
    tryBlocks: ['poke', 'copy'],
    opponentName: 'Replicator',
    opponent: { kind: 'preset', id: 'replicator' },
    rules: RULES,
    stars: (o) => (won(o) ? count(true, o.player.cells >= 300, o.player.cells >= 600) : 0),
    reference: presetBrain('hunter'),
  },
  {
    id: 'hunter',
    title: 'Beat the Hunter',
    goal: 'The Adaptive Hunter changes its aim after each miss. Win.',
    starText: ['Win.', 'Win holding 300 cells or more.', 'Win holding 600 cells or more.'],
    hint: 'The Hunter hides 12 cells. Poke deeper reaches past hidden cells, and copies hold the ground you win.',
    tryBlocks: ['poke', 'copy', 'look'],
    opponentName: 'Adaptive Hunter',
    opponent: { kind: 'preset', id: 'hunter' },
    rules: RULES,
    stars: (o) => (won(o) ? count(true, o.player.cells >= 300, o.player.cells >= 600) : 0),
    reference: presetBrain('hunter'),
  },
];

export const missionById = (id: string): Mission | undefined => MISSIONS.find((mission) => mission.id === id);

/** Stars, with the one rule that needs the body size (mission "Small and quick"). */
export const missionStars = (mission: Mission, outcome: MissionOutcome, bodySize: number): Stars => {
  const base = mission.stars(outcome);
  if (mission.id !== 'small' || base === 0) return base;
  return count(true, bodySize <= 25, bodySize <= 20);
};

/** The opponent as a species for the mission's rules. */
export const opponentSpecies = (mission: Mission): Species | null => {
  const { rules } = mission;
  if (mission.opponent.kind === 'preset') {
    const result = assemblePreset(mission.opponent.id, rules.protectedLimit, rules.arenaSize);
    return result.ok ? result.species : null;
  }
  const compiled = compile(mission.opponent.brain, { protectedLimit: rules.protectedLimit, sizeCap: sizeCap(rules.arenaSize) });
  if (!compiled.ok) return null;
  const result = assemble(compiled.text, { arenaSize: rules.arenaSize, protectedLimit: rules.protectedLimit, sizeCap: sizeCap(rules.arenaSize) });
  return result.ok ? result.species : null;
};

export type MissionConfig = { readonly ok: true; readonly config: GameConfig; readonly bodySize: number } | { readonly ok: false; readonly problem: string };

/** The game of a mission for a player's creature given as source text (a brain is compiled first by the caller). */
export const missionConfig = (mission: Mission, playerText: string, playerName: string): MissionConfig => {
  const { rules } = mission;
  const player = assemble(playerText, { arenaSize: rules.arenaSize, protectedLimit: rules.protectedLimit, sizeCap: sizeCap(rules.arenaSize) });
  if (!player.ok) return { ok: false, problem: `Your creature cannot play this mission: line ${player.errors[0].line}, ${player.errors[0].message}` };
  const opponent = opponentSpecies(mission);
  if (opponent === null) return { ok: false, problem: 'The opponent of this mission could not be built.' };
  const species = player.species.name === 'Untitled' ? { ...player.species, name: playerName } : player.species;
  return {
    ok: true,
    bodySize: species.size,
    config: { species: [species, { ...opponent, name: mission.opponentName }], ...rules },
  };
};

/** Compiles a brain for a mission's rules, or gives the first problem in plain words. */
export const brainTextFor = (mission: Mission, brain: Brain): { ok: true; text: string } | { ok: false; problem: string } => {
  const compiled = compile(brain, { protectedLimit: mission.rules.protectedLimit, sizeCap: sizeCap(mission.rules.arenaSize) });
  if (compiled.ok) return { ok: true, text: compiled.text };
  const first = compiled.problems.find((problem) => problem.severity === 'error') ?? compiled.problems[0];
  return { ok: false, problem: `Your creature cannot play this mission: ${first?.message ?? 'it cannot be built.'}` };
};

/** The outcome of a game (player is species 1). */
export const outcomeOf = (game: Game): MissionOutcome => {
  const [player, opponent] = summarize(game);
  const result = game.result;
  // The start-up placement depends only on the config, so it can be worked out again to tell copies from starters.
  const starters = placeIndividuals(game.config).filter((placement) => placement.species === 1).length;
  return {
    winner: result === null ? null : result.winner === 'draw' ? 'draw' : result.winner === 1 ? 1 : 2,
    t: game.t,
    timeLimit: game.config.timeLimit,
    arenaSize: game.config.arenaSize,
    player: {
      cells: player.cells,
      alive: player.alive,
      copies: Math.max(0, player.created - starters),
      killsMade: player.killsMade,
      killsSuffered: player.killsSuffered,
      removed: player.exterminated !== null,
    },
    opponent: { cells: opponent?.cells ?? 0, alive: opponent?.alive ?? 0 },
  };
};

/** Share of the arena held by the player, 0 to 1. */
export const heldShare = (o: MissionOutcome): number => o.player.cells / o.arenaSize;
