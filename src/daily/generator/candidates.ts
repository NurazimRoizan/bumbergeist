import { BOARD_SIZE, DIRECTIONS, MAX_BELT_LENGTH, MIN_BELT_LENGTH, STICKER_TYPES, getSticker, torusDistance } from '../../core';
import type { BeltEntry, StickerType } from '../../core';
import { buildLessonState } from '../../store/lessonMatch';
import type { LessonMatch } from '../../store/lessonMatch';
import type { DailyLabel, DailyRules } from '../puzzle';
import { resolveRules } from '../puzzle';
import { seededRandom } from './seeded';

/**
 * Builds a candidate puzzle from a seed (daily-puzzle requirement 3.1, decision D101). A candidate is only a guess:
 * the enemy, the start cells and the rules, with no solution yet. `generate.ts` (task 2.2) plays the campaign lab on
 * it and keeps it only if the real engine proves it can be won.
 *
 * The rules are separate "twists", each switched on or off by its own roll, so a new kind of rule is one entry in
 * `TWISTS` and one field of `DailyRules`. All the random draws are made in a fixed order whatever the outcome, so the
 * same seed and label always give the same candidate, and changing one twist's chance does not reshuffle the others.
 * Pure: no React, no stores, no clock.
 */

export type TwistId = 'limitedStickers' | 'beltLimit' | 'starGoal' | 'startCells';

export const TWISTS: readonly TwistId[] = ['limitedStickers', 'beltLimit', 'starGoal', 'startCells'];

/** What a label asks of a candidate. First guesses: task 2.2 tunes them against real win rates, the label itself comes from the lab. */
export interface LabelShape {
  /** The enemy belt length range (inclusive). */
  readonly enemyLength: readonly [number, number];
  /** The round limit range. */
  readonly rounds: readonly [number, number];
  /** The size of a limited sticker set. */
  readonly allowedCount: readonly [number, number];
  /** The belt limit range, when there is one. */
  readonly beltLimit: readonly [number, number];
  /** The chance (0 to 1) that each twist is on. */
  readonly chance: Readonly<Record<TwistId, number>>;
}

export const LABEL_SHAPES: Readonly<Record<DailyLabel, LabelShape>> = {
  easy: {
    enemyLength: [2, 3],
    rounds: [24, 40],
    allowedCount: [4, 5],
    beltLimit: [4, 5],
    chance: { limitedStickers: 0.5, beltLimit: 0.4, starGoal: 0.5, startCells: 0.7 },
  },
  medium: {
    enemyLength: [3, 4],
    rounds: [24, 40],
    allowedCount: [3, 5],
    beltLimit: [3, 5],
    chance: { limitedStickers: 0.7, beltLimit: 0.5, starGoal: 0.6, startCells: 0.8 },
  },
  hard: {
    enemyLength: [4, 5],
    rounds: [30, 50],
    allowedCount: [3, 4],
    beltLimit: [3, 4],
    chance: { limitedStickers: 0.8, beltLimit: 0.6, starGoal: 0.7, startCells: 0.9 },
  },
};

/** A candidate puzzle before it is proved. */
export interface DailyCandidate {
  readonly seed: number;
  readonly label: DailyLabel;
  /** The twists that are on (at least one of the two limits always is). */
  readonly twists: readonly TwistId[];
  readonly match: LessonMatch;
  readonly rules: DailyRules;
  /** A sticker the 3-star goal should ask for, or null. `generate.ts` sets the round once it has a solution. */
  readonly goalSticker: StickerType | null;
}

/** A Peek, to find a target. */
export const PEEK_KINDS: readonly StickerType[] = ['PEEK_HOP', 'PEEK_FAR', 'PEEK_SPIN'];
/** A way to win: knock the enemy out, or out-number it. */
export const FINISHER_KINDS: readonly StickerType[] = ['BONK_HAMMER', 'CLONE_EGG'];

/** Both Critters need room whatever the belt length, and must not start next to each other. */
const MIN_START_DISTANCE = 4;
const START_CELL_TRIES = 24;
const DEFAULT_PATIENCE = 8;

const plainBelt = (length: number): BeltEntry[] =>
  Array.from({ length }, () => ({ type: 'PEEK_HOP' as const, direction: getSticker('PEEK_HOP').direction }));

/** True when the engine can place both Critters for every belt length the player may build. */
export function startsCleanly(match: LessonMatch, maxLength: number): boolean {
  for (let length = MIN_BELT_LENGTH; length <= Math.min(maxLength, MAX_BELT_LENGTH); length++) {
    if (!buildLessonState(match, plainBelt(length)).ok) return false;
  }
  return true;
}

export function buildCandidate(seed: number, label: DailyLabel): DailyCandidate {
  const random = seededRandom(seed);
  const shape = LABEL_SHAPES[label];
  const int = (low: number, high: number): number => low + Math.floor(random() * (high - low + 1));
  const range = (r: readonly [number, number]): number => int(r[0], r[1]);
  const pick = <T>(list: readonly T[]): T => list[int(0, list.length - 1)] as T;

  // Rolls first, in a fixed order.
  const rolls = TWISTS.map(() => random());
  const on = new Set<TwistId>(TWISTS.filter((id, i) => (rolls[i] as number) < shape.chance[id]));
  // A puzzle with no limit at all would only say "win with everything": one of the two limits is always on.
  if (!on.has('limitedStickers') && !on.has('beltLimit')) on.add('limitedStickers');

  // The enemy.
  const enemyBelt: BeltEntry[] = Array.from({ length: range(shape.enemyLength) }, () => {
    const type = pick(STICKER_TYPES);
    const sticker = getSticker(type);
    return { type, direction: sticker.directional ? pick(DIRECTIONS) : sticker.direction };
  });
  const enemyPatience = int(4, 12);
  const maxRounds = range(shape.rounds);

  // The rules.
  const allowedCount = range(shape.allowedCount);
  const limit = range(shape.beltLimit);
  const peek = pick(PEEK_KINDS);
  const finisher = pick(FINISHER_KINDS);
  const shuffled = shuffle(STICKER_TYPES.filter((t) => t !== peek && t !== finisher), random);
  const extraCount = Math.max(0, allowedCount - 2);
  const chosen = new Set<StickerType>([peek, finisher, ...shuffled.slice(0, extraCount)]);
  const goalRoll = random();
  const limited = on.has('limitedStickers')
    ? STICKER_TYPES.filter((t) => chosen.has(t))
    : null;
  const maxLength = on.has('beltLimit') ? limit : undefined;
  const rules: DailyRules = {
    ...(limited === null ? {} : { allowed: limited }),
    ...(maxLength === undefined ? {} : { maxLength }),
  };
  const resolved = resolveRules(rules);
  const goalSticker = on.has('starGoal') ? (resolved.allowed[Math.floor(goalRoll * resolved.allowed.length)] ?? null) : null;

  // The start cells and facings. Drawn from the stream in every case, then used only when the twist is on.
  const cells = Array.from({ length: START_CELL_TRIES }, () => ({
    enemyHead: int(0, BOARD_SIZE - 1),
    playerHead: int(0, BOARD_SIZE - 1),
    enemyFacing: pick(DIRECTIONS),
    playerFacing: pick(DIRECTIONS),
  }));
  const base: LessonMatch = {
    enemyBelt,
    enemyHead: null,
    enemyFacing: 'LEFT',
    enemyPatience,
    playerFacing: 'LEFT',
    playerHead: null,
    playerPatience: DEFAULT_PATIENCE,
    maxRounds,
  };
  let match = base;
  let startCells = false;
  if (on.has('startCells')) {
    for (const c of cells) {
      if (c.enemyHead === c.playerHead || torusDistance(c.enemyHead, c.playerHead) < MIN_START_DISTANCE) continue;
      const candidate: LessonMatch = { ...base, ...c, enemyHead: c.enemyHead, playerHead: c.playerHead };
      if (startsCleanly(candidate, resolved.maxLength)) {
        match = candidate;
        startCells = true;
        break;
      }
    }
  }
  const twists = TWISTS.filter((id) => (id === 'startCells' ? startCells : on.has(id)));
  return { seed, label, twists, match, rules, goalSticker };
}

/** A seeded Fisher-Yates shuffle (a copy). */
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

