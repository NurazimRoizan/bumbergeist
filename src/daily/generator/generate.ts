import type { BeltEntry, StickerType } from '../../core';
import { beltOptions, playBelt, searchWins, spaceSizeOf } from '../../campaign/lab/search';
import type { WinRecord } from '../../campaign/lab/search';
import { starsFor } from '../../campaign/stars';
import type { StarGoal } from '../../campaign/types';
import { labelForIndex } from '../pool';
import { puzzleToLevel, resolveRules, validatePuzzle } from '../puzzle';
import type { DailyLabel, DailyPuzzle } from '../puzzle';
import { buildCandidate } from './candidates';
import type { DailyCandidate } from './candidates';
import { seededRandom } from './seeded';

/**
 * The generator's loop (daily-puzzle requirements 3.1 to 3.4, decisions D101, D104, D105): candidate, the campaign
 * lab, keep or drop, until the pool has its count. It runs only offline, under Node (`npm run daily-gen`), never in
 * the app. Every kept puzzle was won by the real engine during the search and is checked again here.
 *
 * Determinism: a slot's candidates use the seeds `seed + slot * 1000 + attempt`, so the same parameters always give
 * the same pool, and a run can be stopped and continued (`existing`) without changing the result.
 */

/** How a label sorts puzzles: the share of searched belts that win, and the fewest winning belts. */
export interface RateWindow {
  readonly minPercent: number;
  readonly maxPercent: number;
  readonly minWins: number;
}

/**
 * Tuned on 270 random candidates (90 per label, win rate over the belts of 2 to 3 stickers): random enemies are mostly
 * easy (the mean win rate is about 30% in every label and only about 1 in 5 is under 1%), so the windows are cut from that
 * spread, not from the first guess. Easy stops at 60% (owner, task 2.3: at 90% almost any belt wins) (hard 0.05% to 0.4% threw away over 100 candidates a slot). The sample week the owner
 * approves (task 2.3) is what finally decides them.
 */
export const DEFAULT_WINDOWS: Readonly<Record<DailyLabel, RateWindow>> = {
  easy: { minPercent: 20, maxPercent: 60, minWins: 10 },
  medium: { minPercent: 3, maxPercent: 20, minWins: 6 },
  hard: { minPercent: 0.1, maxPercent: 1.5, minWins: 3 },
};

export interface GenerateParams {
  readonly seed: number;
  /** The most matches one candidate's search may play (the search length is the longest that fits). */
  readonly budgetMatches: number;
  /** Candidates tried for one slot before giving up (at most 999). */
  readonly maxAttempts: number;
  readonly windows: Readonly<Record<DailyLabel, RateWindow>>;
  /** Belts played in the cheap sampling pre-screen before the full search (0 turns it off). */
  readonly screenSamples: number;
}

export const DEFAULT_PARAMS: GenerateParams = { seed: 1, budgetMatches: 4000, maxAttempts: 400, windows: DEFAULT_WINDOWS, screenSamples: 300 };

export type DropReason =
  | 'no-win'
  | 'rate-low'
  | 'rate-high'
  | 'few-wins'
  | 'no-start-belt'
  | 'invalid'
  | 'duplicate';

export interface CandidateStats {
  readonly searched: number;
  readonly wins: number;
  readonly ratePercent: number;
  /** The longest belt searched. */
  readonly searchLength: number;
  readonly complete: boolean;
}

export interface Evaluation {
  readonly puzzle: DailyPuzzle | null;
  readonly drop: DropReason | null;
  readonly detail: string;
  readonly stats: CandidateStats;
}

const pad = (index: number): string => String(index + 1).padStart(3, '0');

/** The ideal answer is 3 stickers (owner, task 2.3). It is never told to the player; the generator just prefers it. */
export const IDEAL_LENGTH = 3;

/** A search of belts of 2 to 3 stickers is always run when it costs at most this many matches (8 stickers: 8420). */
export const MAX_IDEAL_SEARCH = 9000;

/**
 * The longest belt length (2 up to `maxLength`) whose whole search fits in the budget. It is at least 3 when the belt
 * limit allows it and the search of 2 to 3 costs at most `MAX_IDEAL_SEARCH`, so an answer of the ideal length can be found.
 */
export function searchLengthFor(optionCount: number, maxLength: number, budgetMatches: number): number {
  let length = 2;
  while (length < maxLength && spaceSizeOf(optionCount, 2, length + 1) <= budgetMatches) length++;
  if (length < IDEAL_LENGTH && maxLength >= IDEAL_LENGTH && spaceSizeOf(optionCount, 2, IDEAL_LENGTH) <= MAX_IDEAL_SEARCH) length = IDEAL_LENGTH;
  return Math.min(length, maxLength);
}
const fewestFirst = (a: WinRecord, b: WinRecord): number => a.belt.length - b.belt.length || a.rounds - b.rounds;

const pickBest = (wins: readonly WinRecord[]): WinRecord | null => {
  let best: WinRecord | null = null;
  for (const win of wins) if (best === null || fewestFirst(win, best) < 0) best = win;
  return best;
};

const uses = (win: WinRecord, sticker: StickerType): boolean => win.belt.some((e) => e.type === sticker);

/** How many rounds of slack a star goal gives beyond the proving solution (a fifth, at least two). */
const goalSlack = (rounds: number): number => Math.max(2, Math.ceil(rounds * 0.2));

/** The best win of the ideal length when there is one, else the shortest (fewest rounds among equals). */
const pickIdeal = (wins: readonly WinRecord[]): WinRecord | null => {
  const ideal = wins.filter((w) => w.belt.length === IDEAL_LENGTH);
  return pickBest(ideal.length > 0 ? ideal : wins);
};

/**
 * The solution to store and the 3-star goal, from the winning belts (owner, task 2.3). A knockout is always preferred
 * to a win on tiles (the goal of a tile win cannot end before the last round, so it says little), and a win of the ideal
 * length to a shorter or longer one. With a goal sticker, the solution is the best of those that use it, and the goal
 * is "win with it by a few rounds after the solution"; when no good win uses it the goal is dropped. A puzzle that can
 * only be won on tiles gets a goal on its first sticker, so 3 stars stay possible.
 */
export function chooseSolution(
  wins: readonly WinRecord[],
  goalSticker: StickerType | null,
  maxRounds: number,
): { readonly win: WinRecord; readonly goal: StarGoal | null } | null {
  // A win recorded in round 0 (before the first round counts) cannot be a puzzle's par; the validator refuses it.
  const real = wins.filter((w) => w.rounds >= 1);
  const knockouts = real.filter((w) => w.reason === 'KNOCKOUT');
  const pool = knockouts.length > 0 ? knockouts : real;
  const goalOf = (win: WinRecord, sticker: StickerType): StarGoal => ({
    sticker,
    withinRounds: Math.min(maxRounds, win.rounds + goalSlack(win.rounds)),
  });
  if (goalSticker !== null) {
    const withSticker = pickIdeal(pool.filter((w) => uses(w, goalSticker)));
    if (withSticker !== null) return { win: withSticker, goal: goalOf(withSticker, goalSticker) };
  }
  const best = pickIdeal(pool);
  if (best === null) return null;
  if (best.reason === 'KNOCKOUT') return { win: best, goal: null };
  const first = best.belt[0]?.type;
  return first === undefined ? null : { win: best, goal: { sticker: first, withinRounds: Math.min(maxRounds, best.rounds) } };
}
/** A belt of the allowed stickers that does NOT win, drawn from the candidate's seed; null when none is found. */
function findStartBelt(candidate: DailyCandidate, options: readonly BeltEntry[], maxLength: number, solution: readonly BeltEntry[]): BeltEntry[] | null {
  const random = seededRandom(candidate.seed ^ 0x5bd1e995);
  const top = Math.min(3, maxLength);
  for (let tries = 0; tries < 80; tries++) {
    const length = 2 + Math.floor(random() * (top - 1));
    const belt = Array.from({ length }, () => options[Math.floor(random() * options.length)] as BeltEntry);
    if (playBelt(candidate.match, belt) === null && JSON.stringify(belt) !== JSON.stringify(solution)) return belt;
  }
  return null;
}

/** The belt at position `index` of the search order (shorter belts first, then the odometer order of `searchWins`). */
export function beltAt(options: readonly BeltEntry[], minLength: number, maxLength: number, index: number): BeltEntry[] {
  let rest = index;
  for (let length = minLength; length <= maxLength; length++) {
    const size = options.length ** length;
    if (rest < size) {
      const belt: BeltEntry[] = [];
      for (let slot = length - 1; slot >= 0; slot--) {
        belt[slot] = options[rest % options.length] as BeltEntry;
        rest = Math.floor(rest / options.length);
      }
      return belt;
    }
    rest -= size;
  }
  return [];
}

/**
 * A cheap look before the full search: plays `samples` belts drawn evenly from the whole search space and says whether
 * the share that wins is far above what the label allows (two and a half times its top, at least 2% and at most 25 points above it). Only "too easy" is judged
 * this way; a needle (a rare win) is not visible in a small sample, so those go on to the full search.
 */
function tooEasyBySample(candidate: DailyCandidate, options: readonly BeltEntry[], searchLength: number, params: GenerateParams): boolean {
  if (params.screenSamples <= 0) return false;
  const window = params.windows[candidate.label];
  const limit = Math.max(2, Math.min(window.maxPercent * 2.5, window.maxPercent + 25));
  if (limit >= 100) return false;
  const space = spaceSizeOf(options.length, 2, searchLength);
  const random = seededRandom(candidate.seed ^ 0x2c1b3c6d);
  let wins = 0;
  for (let i = 0; i < params.screenSamples; i++) {
    const belt = beltAt(options, 2, searchLength, Math.floor(random() * space));
    const played = playBelt(candidate.match, belt);
    if (played !== null && played !== 'rejected') wins++;
  }
  return (wins / params.screenSamples) * 100 > limit;
}

/** Runs the lab on one candidate and returns the puzzle, or why it was dropped. */
export function evaluateCandidate(candidate: DailyCandidate, index: number, params: GenerateParams = DEFAULT_PARAMS): Evaluation {
  const resolved = resolveRules(candidate.rules);
  const options = beltOptions(resolved.allowed);
  const searchLength = searchLengthFor(options.length, resolved.maxLength, params.budgetMatches);
  if (tooEasyBySample(candidate, options, searchLength, params)) {
    return { puzzle: null, drop: 'rate-high', detail: 'sample', stats: { searched: params.screenSamples, wins: 0, ratePercent: 0, searchLength, complete: false } };
  }
  const result = searchWins(
    { match: candidate.match, allowed: resolved.allowed },
    { minLength: 2, maxLength: searchLength, budgetMatches: params.budgetMatches },
  );
  const wins = result.wins.length;
  const ratePercent = result.searched === 0 ? 0 : (wins / result.searched) * 100;
  const stats: CandidateStats = { searched: result.searched, wins, ratePercent, searchLength, complete: result.complete };
  const drop = (reason: DropReason, detail = ''): Evaluation => ({ puzzle: null, drop: reason, detail, stats });

  const window = params.windows[candidate.label];
  if (wins === 0) return drop('no-win');
  if (ratePercent < window.minPercent) return drop('rate-low');
  if (ratePercent > window.maxPercent) return drop('rate-high');
  if (wins < window.minWins) return drop('few-wins');

  const chosen = chooseSolution(result.wins, candidate.goalSticker, candidate.match.maxRounds);
  if (chosen === null) return drop('no-win');
  const solution = chosen.win.belt;
  const startBelt = findStartBelt(candidate, options, resolved.maxLength, solution);
  if (startBelt === null) return drop('no-start-belt');

  const puzzle: DailyPuzzle = {
    id: `D-${pad(index)}`,
    seed: candidate.seed,
    label: candidate.label,
    match: candidate.match,
    rules: candidate.rules,
    startBelt,
    solution,
    par: { rounds: chosen.win.rounds, beltLength: solution.length, reason: chosen.win.reason },
    ...(chosen.goal === null ? {} : { starGoal: chosen.goal }),
  };

  // Proof, again, with a fresh engine run and the real star rubric: it wins as recorded and earns 3 stars.
  const again = playBelt(puzzle.match, puzzle.solution);
  if (again === null || again === 'rejected' || again.rounds !== puzzle.par.rounds || again.reason !== puzzle.par.reason) {
    return drop('invalid', 'the solution does not replay as recorded');
  }
  const stars = starsFor(puzzleToLevel(puzzle), { winner: 'PLAYER', reason: again.reason, rounds: again.rounds, belt: puzzle.solution });
  if (stars !== 3) return drop('invalid', `the solution earns ${stars} stars, not 3`);
  const problems = validatePuzzle(puzzle);
  if (problems.length > 0) return drop('invalid', problems.join('; '));
  return { puzzle, drop: null, detail: '', stats };
}

/** What makes two puzzles the same: the enemy, the start layout and the rules. */
export const puzzleKey = (puzzle: Pick<DailyPuzzle, 'match' | 'rules'>): string =>
  JSON.stringify([puzzle.match, puzzle.rules.allowed ?? null, puzzle.rules.maxLength ?? null]);

export interface SlotResult {
  readonly puzzle: DailyPuzzle | null;
  readonly attempts: number;
  readonly drops: Readonly<Partial<Record<DropReason, number>>>;
  readonly stats: CandidateStats | null;
  readonly timedOut: boolean;
  /** Why candidates were dropped as invalid (the first few), so a bug does not hide in a count. */
  readonly invalid: readonly string[];
}

/** Finds the puzzle for one pool slot: its label comes from the weekday of the slot (D104). */
export function generateSlot(
  index: number,
  params: GenerateParams = DEFAULT_PARAMS,
  seen: ReadonlySet<string> = new Set(),
  deadline: number = Infinity,
  now: () => number = Date.now,
): SlotResult {
  const label = labelForIndex(index);
  const drops: Partial<Record<DropReason, number>> = {};
  const invalid: string[] = [];
  const bump = (reason: DropReason): void => {
    drops[reason] = (drops[reason] ?? 0) + 1;
  };
  for (let attempt = 0; attempt < Math.min(params.maxAttempts, 999); attempt++) {
    if (now() >= deadline) return { puzzle: null, attempts: attempt, drops, stats: null, timedOut: true, invalid };
    const candidate = buildCandidate(params.seed + index * 1000 + attempt, label);
    const evaluation = evaluateCandidate(candidate, index, params);
    if (evaluation.puzzle === null) {
      bump(evaluation.drop ?? 'invalid');
      if (evaluation.drop === 'invalid' && invalid.length < 3) invalid.push(`seed ${candidate.seed}: ${evaluation.detail}`);
      continue;
    }
    if (seen.has(puzzleKey(evaluation.puzzle))) {
      bump('duplicate');
      continue;
    }
    return { puzzle: evaluation.puzzle, attempts: attempt + 1, drops, stats: evaluation.stats, timedOut: false, invalid };
  }
  return { puzzle: null, attempts: params.maxAttempts, drops, stats: null, timedOut: false, invalid };
}

export interface PoolRun {
  readonly puzzles: readonly DailyPuzzle[];
  readonly slots: readonly SlotResult[];
  /** Why it stopped before `count`, or null when the pool is complete. */
  readonly stoppedBy: 'time-limit' | 'no-puzzle-found' | null;
}

/**
 * Fills pool slots from `existing.length` up to `count` (the pool continues, it is never reshuffled). Stops at the time
 * limit or when a slot finds nothing; what it has is returned either way.
 */
export function generatePool(
  count: number,
  params: GenerateParams = DEFAULT_PARAMS,
  options: { readonly existing?: readonly DailyPuzzle[]; readonly timeLimitMs?: number; readonly now?: () => number; readonly onSlot?: (index: number, slot: SlotResult) => void } = {},
): PoolRun {
  const now = options.now ?? Date.now;
  const deadline = options.timeLimitMs === undefined ? Infinity : now() + options.timeLimitMs;
  const puzzles: DailyPuzzle[] = [...(options.existing ?? [])];
  const seen = new Set(puzzles.map(puzzleKey));
  const slots: SlotResult[] = [];
  for (let index = puzzles.length; index < count; index++) {
    const slot = generateSlot(index, params, seen, deadline, now);
    slots.push(slot);
    options.onSlot?.(index, slot);
    if (slot.puzzle === null) return { puzzles, slots, stoppedBy: slot.timedOut ? 'time-limit' : 'no-puzzle-found' };
    puzzles.push(slot.puzzle);
    seen.add(puzzleKey(slot.puzzle));
  }
  return { puzzles, slots, stoppedBy: null };
}

