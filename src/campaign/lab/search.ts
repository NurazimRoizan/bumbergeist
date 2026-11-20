import { DIRECTIONS, MAX_BELT_LENGTH, MIN_BELT_LENGTH, countTiles, getSticker, stepSimulation } from '../../core';
import type { BeltEntry, StickerType } from '../../core';
import { buildLessonState } from '../../store/lessonMatch';
import type { LessonMatch } from '../../store/lessonMatch';

/**
 * The level lab's search (campaign requirement 4.1): every belt made of a level's allowed stickers, shortest first,
 * played through the pure engine, keeping the ones the Player wins. Pure and framework-free: it runs in tests and
 * in the offline report, never in the app.
 *
 * Pruning (requirement 4.2): belts the engine refuses (for example a long Critter that would start on top of the
 * enemy) are skipped and counted as `rejected`. Rotations of a smaller winning belt are NOT skipped: the first
 * sticker acts first and the Critter's size changes with the belt length, so a rotation is a different match, not a
 * repeat. The budget is the way to keep a search short.
 */

/** What a search needs from a level. A `CampaignLevel` fits; so does an old preset with a sticker set made up for the report. */
export interface SearchTarget {
  readonly match: LessonMatch;
  readonly allowed: readonly StickerType[];
}

export interface SearchOptions {
  /** Shortest belt to try. Default 2 (the engine's minimum). */
  readonly minLength?: number;
  /** Longest belt to try. Default 4. */
  readonly maxLength?: number;
  /** Stop after this many matches have been played (rejected belts do not count). Default 20000. */
  readonly budgetMatches?: number;
  /** Also stop after this many milliseconds. Off by default; with it the result can differ between machines. */
  readonly budgetMs?: number;
  /** Use these stickers instead of `target.allowed`. */
  readonly stickers?: readonly StickerType[];
}

/** One winning belt and how it won. */
export interface WinRecord {
  readonly belt: readonly BeltEntry[];
  /** The round the match ended in (a knockout ends early, a time win at the round limit). */
  readonly rounds: number;
  readonly turns: number;
  readonly reason: 'KNOCKOUT' | 'TIME_LIMIT';
  readonly playerTiles: number;
  readonly enemyTiles: number;
}

export interface SearchResult {
  /** The winning belts, in the order they were found (shorter belts first, then the option order). */
  readonly wins: readonly WinRecord[];
  /** Matches played. */
  readonly searched: number;
  /** Belts the engine refused to start. */
  readonly rejected: number;
  /** True when every belt in the range was tried; false when the budget ran out first. */
  readonly complete: boolean;
  readonly stoppedBy: 'budget-matches' | 'budget-time' | null;
  /** How many belts the range holds (played, rejected and not reached). */
  readonly spaceSize: number;
  /** The lengths actually searched (after clamping to the engine's 2 to 6). */
  readonly minLength: number;
  readonly maxLength: number;
}

export const DEFAULT_MAX_LENGTH = 4;
export const DEFAULT_BUDGET_MATCHES = 20000;

/** The stickers as belt entries to choose from: a directional sticker once per direction, any other once. */
export function beltOptions(stickers: readonly StickerType[]): BeltEntry[] {
  const options: BeltEntry[] = [];
  for (const type of new Set(stickers)) {
    const sticker = getSticker(type);
    if (sticker.directional) for (const direction of DIRECTIONS) options.push({ type, direction });
    else options.push({ type, direction: sticker.direction });
  }
  return options;
}

/** How many belts of `minLength` to `maxLength` stickers can be made from `optionCount` options. */
export function spaceSizeOf(optionCount: number, minLength: number, maxLength: number): number {
  let total = 0;
  for (let length = minLength; length <= maxLength; length++) total += optionCount ** length;
  return total;
}

const MAX_STEPS = 6000;

/**
 * Plays one match to its end without recording events (faster than `runLesson`, which keeps them; a test checks they
 * agree). Returns the win, null when the Player does not win, or 'rejected' when the engine refuses the belt.
 */
export function playBelt(match: LessonMatch, belt: readonly BeltEntry[]): WinRecord | null | 'rejected' {
  const built = buildLessonState(match, belt);
  if (!built.ok) return 'rejected';
  let state = built.value;
  for (let i = 0; i < MAX_STEPS && state.winner === null; i++) state = stepSimulation(state).nextState;
  if (state.winner !== 'PLAYER') return null;
  const playerTiles = countTiles(state, 'PLAYER');
  const enemyTiles = countTiles(state, 'ENEMY');
  return {
    belt,
    rounds: state.roundNumber,
    turns: state.turnNumber,
    reason: enemyTiles === 0 ? 'KNOCKOUT' : 'TIME_LIMIT',
    playerTiles,
    enemyTiles,
  };
}

const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, Math.floor(n)));

/** Searches for belts the Player wins with. Deterministic for a given input unless `budgetMs` cuts it short. */
export function searchWins(target: SearchTarget, options: SearchOptions = {}): SearchResult {
  const choices = beltOptions(options.stickers ?? target.allowed);
  const minLength = clamp(options.minLength ?? MIN_BELT_LENGTH, MIN_BELT_LENGTH, MAX_BELT_LENGTH);
  const maxLength = clamp(options.maxLength ?? DEFAULT_MAX_LENGTH, minLength, MAX_BELT_LENGTH);
  const budgetMatches = options.budgetMatches ?? DEFAULT_BUDGET_MATCHES;
  const budgetMs = options.budgetMs;
  const started = Date.now();
  const spaceSize = spaceSizeOf(choices.length, minLength, maxLength);

  const wins: WinRecord[] = [];
  let searched = 0;
  let rejected = 0;
  let stoppedBy: SearchResult['stoppedBy'] = null;

  if (choices.length > 0) {
    lengths: for (let length = minLength; length <= maxLength; length++) {
      // An odometer over the option list: the last slot changes fastest, so the order is stable.
      const digits = new Array<number>(length).fill(0);
      for (;;) {
        if (searched >= budgetMatches) {
          stoppedBy = 'budget-matches';
          break lengths;
        }
        if (budgetMs !== undefined && Date.now() - started >= budgetMs) {
          stoppedBy = 'budget-time';
          break lengths;
        }
        const belt = digits.map((d) => choices[d] as BeltEntry);
        const played = playBelt(target.match, belt);
        if (played === 'rejected') rejected++;
        else {
          searched++;
          if (played !== null) wins.push(played);
        }
        let slot = length - 1;
        while (slot >= 0 && (digits[slot] as number) === choices.length - 1) {
          digits[slot] = 0;
          slot--;
        }
        if (slot < 0) break;
        digits[slot] = (digits[slot] as number) + 1;
      }
    }
  }

  return { wins, searched, rejected, complete: stoppedBy === null, stoppedBy, spaceSize, minLength, maxLength };
}
