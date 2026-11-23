import { MAX_BELT_LENGTH, MIN_BELT_LENGTH, STICKER_TYPES } from '../core';
import type { BeltEntry, StickerType } from '../core';
import type { StarGoal, CampaignLevel } from '../campaign/types';
import { validateLevel } from '../campaign/validate';
import type { LessonMatch } from '../store/lessonMatch';

/**
 * What a daily puzzle is (daily-puzzle requirement 2, decisions D101 and D104). A puzzle is a match (the enemy, the
 * start cells and facings, the patience, the round limit) plus a set of OPTIONAL RULES that twist it: which stickers
 * may be used, how long the belt may be, a 3-star goal of its own. Each rule is separate and optional, so a new kind
 * of rule is one new optional field and one check, never a rewrite. Every puzzle also stores the answer it was proved
 * with (`solution`), but a player may win another way. Pure data: no React, no stores.
 */

export type DailyLabel = 'easy' | 'medium' | 'hard';

export const DAILY_LABELS: readonly DailyLabel[] = ['easy', 'medium', 'hard'];

/** The optional rules of a puzzle. A missing rule is not a limit. */
export interface DailyRules {
  /** The stickers the player may use. Missing means all eight. */
  readonly allowed?: readonly StickerType[];
  /** The most stickers the belt may hold (2 to 6). Missing means 6. */
  readonly maxLength?: number;
}

export interface DailyPuzzle {
  /** `D-<index>`, unique in a pool. */
  readonly id: string;
  /** The generator's seed for this puzzle. */
  readonly seed: number;
  readonly label: DailyLabel;
  /** The enemy and the match settings, the same data a lesson or a campaign level uses (D79). */
  readonly match: LessonMatch;
  readonly rules: DailyRules;
  /** The belt the puzzle opens with: from the allowed stickers, within the limit, never already winning. */
  readonly startBelt: readonly BeltEntry[];
  /** A belt that wins within the rules; it proves the puzzle can be won and sets the par. */
  readonly solution: readonly BeltEntry[];
  /** What `solution` produces. A test recomputes it from the engine. */
  readonly par: { readonly rounds: number; readonly beltLength: number; readonly reason: 'KNOCKOUT' | 'TIME_LIMIT' };
  /** This puzzle's own 3-star goal (D90 style). Missing means 3 stars is a knockout within `par.rounds`. */
  readonly starGoal?: StarGoal;
}

/** The rules with their defaults filled in. */
export interface ResolvedRules {
  readonly allowed: readonly StickerType[];
  readonly maxLength: number;
}

export const resolveRules = (rules: DailyRules): ResolvedRules => ({
  allowed: rules.allowed ?? STICKER_TYPES,
  maxLength: rules.maxLength ?? MAX_BELT_LENGTH,
});

/** True when a belt keeps a puzzle's rules: no longer than `maxLength`, only `allowed` stickers (a missing rule is no limit). */
export const beltFollowsRules = (items: readonly (StickerType | BeltEntry)[], rules: DailyRules): boolean => {
  if (rules.maxLength !== undefined && items.length > rules.maxLength) return false;
  const { allowed } = rules;
  return allowed === undefined || items.every((item) => allowed.includes(typeof item === 'string' ? item : item.type));
};

/**
 * A puzzle as the campaign's level type, so the campaign's validator, the star rubric (`starsFor`) and the level lab
 * can be reused as they are. The name and blurb are placeholders that satisfy the validator; nothing shows them.
 */
export function puzzleToLevel(puzzle: DailyPuzzle): CampaignLevel {
  const number = Number.parseInt(puzzle.id.replace(/\D+/g, ''), 10);
  return {
    id: puzzle.id,
    chapter: 1,
    number: Number.isInteger(number) && number >= 1 ? number : 1,
    name: puzzle.id,
    blurb: puzzle.label,
    teaches: null,
    match: puzzle.match,
    allowed: resolveRules(puzzle.rules).allowed,
    unlocks: [],
    startBelt: puzzle.startBelt,
    solution: puzzle.solution,
    par: puzzle.par,
    ...(puzzle.starGoal === undefined ? {} : { starGoal: puzzle.starGoal }),
  };
}

const ID_PATTERN = /^D-\d{3,}$/;
/** The campaign validator's message for a belt length the engine cannot start; a daily limit makes the longer ones moot. */
const CANNOT_START = /^[^:]*: a belt of (\d+) stickers cannot start/;

/**
 * Checks a puzzle's data and returns every problem in plain words (empty means well formed). It reuses the campaign
 * validator and adds the daily rules: the id, the label, the belt limit (2 to 6), and the start belt and the solution
 * fitting inside it. A belt longer than the puzzle's limit can never be built, so the validator's "this length cannot
 * start" complaints are only kept up to the limit. It does not play the solution (that is the pool test).
 */
export function validatePuzzle(puzzle: DailyPuzzle): string[] {
  const problems: string[] = [];
  const add = (text: string): void => {
    problems.push(`${puzzle.id || '(no id)'}: ${text}`);
  };
  if (!ID_PATTERN.test(puzzle.id)) add('id must look like D-001');
  if (!DAILY_LABELS.includes(puzzle.label)) add(`label "${puzzle.label}" is not easy, medium or hard`);
  const { maxLength } = resolveRules(puzzle.rules);
  if (!Number.isInteger(maxLength) || maxLength < MIN_BELT_LENGTH || maxLength > MAX_BELT_LENGTH) {
    add(`belt limit ${maxLength} is outside ${MIN_BELT_LENGTH} to ${MAX_BELT_LENGTH}`);
  }
  for (const [label, belt] of [['start belt', puzzle.startBelt], ['solution', puzzle.solution]] as const) {
    if (belt.length > maxLength) add(`${label} has ${belt.length} stickers, more than the limit ${maxLength}`);
  }
  for (const problem of validateLevel(puzzleToLevel(puzzle))) {
    const tooLong = CANNOT_START.exec(problem);
    if (tooLong !== null && Number(tooLong[1]) > maxLength) continue;
    problems.push(problem);
  }
  return problems;
}