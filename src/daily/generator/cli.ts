import { getSticker, toRowCol } from '../../core';
import type { BeltEntry } from '../../core';
import { stickerName } from '../../ui/stickerCopy';
import { dateKey, dateOfDayNumber, weekday } from '../dates';
import { resolveRules } from '../puzzle';
import type { DailyPuzzle } from '../puzzle';
import { DEFAULT_PARAMS } from './generate';

/**
 * The command line of the pool generator (daily-puzzle requirement 3.1), as pure functions so it can be tested:
 * `npm run daily-gen -- --count 406 --seed 1 --time-limit 30 --resume`. `scripts/daily-gen.mjs` hands the words to the
 * report test, which parses them here, runs the generator and saves the file.
 */
export interface GenArgs {
  /** How many puzzles the pool should hold (a multiple of 7 keeps the weekday labels lined up, D104). */
  readonly count: number;
  readonly seed: number;
  /** Where the script reads an earlier pool from (with `resume`) and writes the new one. */
  readonly out: string;
  /** Stop after this many minutes and keep what was found. */
  readonly timeLimitMinutes: number;
  readonly budget: number;
  readonly maxAttempts: number;
  /** Continue from the puzzles already in `out`. */
  readonly resume: boolean;
  /** Print the numbers and write nothing. */
  readonly dryRun: boolean;
  /** Print every puzzle in words (date, label, enemy, rules, solution). */
  readonly describe: boolean;
}

export const DEFAULT_ARGS: GenArgs = {
  count: 406,
  seed: DEFAULT_PARAMS.seed,
  out: 'src/daily/pool.json',
  timeLimitMinutes: 20,
  budget: DEFAULT_PARAMS.budgetMatches,
  maxAttempts: DEFAULT_PARAMS.maxAttempts,
  resume: false,
  dryRun: false,
  describe: false,
};

export type ParsedGenArgs = { readonly ok: true; readonly args: GenArgs } | { readonly ok: false; readonly error: string };

const whole = (flag: string, text: string | undefined, min: number): number | string => {
  const n = Number(text);
  return text !== undefined && text.trim() !== '' && Number.isInteger(n) && n >= min ? n : `${flag} needs a whole number of at least ${min}, got "${text ?? ''}"`;
};

export function parseGenArgs(argv: readonly string[]): ParsedGenArgs {
  let args: GenArgs = DEFAULT_ARGS;
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i] as string;
    const number = (min: number): number | string => whole(word, argv[++i], min);
    const set = (key: 'count' | 'seed' | 'timeLimitMinutes' | 'budget' | 'maxAttempts', min: number): string | null => {
      const n = number(min);
      if (typeof n === 'string') return n;
      args = { ...args, [key]: n };
      return null;
    };
    let error: string | null = null;
    if (word === '--count') error = set('count', 1);
    else if (word === '--seed') error = set('seed', 0);
    else if (word === '--time-limit') error = set('timeLimitMinutes', 1);
    else if (word === '--budget') error = set('budget', 100);
    else if (word === '--max-attempts') {
      error = set('maxAttempts', 1);
      if (error === null && args.maxAttempts > 999) error = '--max-attempts is at most 999';
    } else if (word === '--out') {
      const value = argv[++i];
      if (value === undefined || value.trim() === '') error = '--out needs a file path';
      else args = { ...args, out: value };
    } else if (word === '--resume') args = { ...args, resume: true };
    else if (word === '--dry-run') args = { ...args, dryRun: true };
    else if (word === '--describe') args = { ...args, describe: true };
    else error = `unknown option "${word}"`;
    if (error !== null) return { ok: false, error };
  }
  return { ok: true, args };
}

/** The saved pool file: one puzzle per line, in pool order, so the same pool is the same file and a diff is readable. */
export const serializePool = (puzzles: readonly DailyPuzzle[]): string => `[\n${puzzles.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const beltText = (belt: readonly BeltEntry[]): string =>
  belt.map((e) => (getSticker(e.type).directional ? `${stickerName(e.type)} ${e.direction.toLowerCase()}` : stickerName(e.type))).join(', ');

const cellText = (cell: number | null): string => {
  if (cell === null) return 'default';
  const { row, col } = toRowCol(cell);
  return `row ${row + 1} col ${col + 1}`;
};

/**
 * A puzzle in plain words, for the owner to read (the sample week, daily-puzzle task 2.3). `index` is the slot, which
 * fixes the date the puzzle is first shown on; `ratePercent` is the generator's win rate for it, when known.
 */
export function describePuzzle(puzzle: DailyPuzzle, index: number, ratePercent?: number): string {
  const date = dateOfDayNumber(index);
  const rules = resolveRules(puzzle.rules);
  const m = puzzle.match;
  const lines = [
    `${puzzle.id}  ${dateKey(date)} ${WEEKDAYS[weekday(date)]}  ${puzzle.label.toUpperCase()}${ratePercent === undefined ? '' : `  (${ratePercent.toFixed(2)}% of belts win)`}`,
    `  enemy: ${beltText(m.enemyBelt)}; faces ${m.enemyFacing.toLowerCase()}, at ${cellText(m.enemyHead)}, patience ${m.enemyPatience}`,
    `  you: face ${m.playerFacing.toLowerCase()}, at ${cellText(m.playerHead)}; ${m.maxRounds} rounds`,
    `  stickers: ${puzzle.rules.allowed === undefined ? 'all 8' : puzzle.rules.allowed.map(stickerName).join(', ')}; belt: ${puzzle.rules.maxLength === undefined ? 'up to 6' : `up to ${rules.maxLength}`}`,
    `  3 stars: ${puzzle.starGoal === undefined ? `knock them out by round ${puzzle.par.rounds}` : `win with ${stickerName(puzzle.starGoal.sticker)} on the belt by round ${puzzle.starGoal.withinRounds}`}`,
    `  start belt: ${beltText(puzzle.startBelt)}`,
    `  solution: ${beltText(puzzle.solution)} (${puzzle.par.reason === 'KNOCKOUT' ? 'knockout' : 'tiles'} in round ${puzzle.par.rounds})`,
  ];
  return lines.join('\n');
}