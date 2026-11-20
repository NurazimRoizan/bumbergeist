import {
  BOARD_SIZE,
  MAX_BELT_LENGTH,
  MAX_PEEK_PATIENCE,
  MIN_BELT_LENGTH,
  MIN_PEEK_PATIENCE,
  STICKER_TYPES,
  getSticker,
  isDirection,
} from '../core';
import type { BeltEntry, StickerType } from '../core';
import { buildLessonState } from '../store/lessonMatch';
import type { CampaignLevel } from './types';

/** The most words a level name may have (campaign requirement 2.4). */
export const MAX_NAME_WORDS = 3;
/** The most words a level blurb may have (campaign requirement 2.4). */
export const MAX_BLURB_WORDS = 12;
/** The most words a hint may have: one short sentence (campaign requirement 7.5). */
export const MAX_HINT_WORDS = 12;

const words = (text: string): number => text.trim().split(/\s+/).filter((w) => w.length > 0).length;

const isStickerType = (value: string): value is StickerType => STICKER_TYPES.some((t) => t === value);

const isInt = (n: number): boolean => Number.isInteger(n);

/**
 * Checks a level's data (campaign requirement 1.4) and returns every problem found, in plain words; an empty list
 * means the level is well formed. It does NOT play the solution: that is `levels.test.ts` (task 1.5). It does ask the
 * engine to build the match, so an overlapping start or a rejected belt is reported here too. Pure and never throws.
 */
export function validateLevel(level: CampaignLevel): string[] {
  const problems: string[] = [];
  const add = (text: string): void => {
    problems.push(`${level.id || '(no id)'}: ${text}`);
  };

  if (level.id.trim() === '') add('id is empty');
  if (!isInt(level.chapter) || level.chapter < 1) add(`chapter ${level.chapter} is not a whole number from 1`);
  if (!isInt(level.number) || level.number < 1) add(`number ${level.number} is not a whole number from 1`);

  if (words(level.name) < 1 || words(level.name) > MAX_NAME_WORDS) add(`name must be 1 to ${MAX_NAME_WORDS} words`);
  if (words(level.blurb) < 1 || words(level.blurb) > MAX_BLURB_WORDS) add(`blurb must be 1 to ${MAX_BLURB_WORDS} words`);
  if (level.hint !== undefined && words(level.hint) < 1) add('hint is empty (leave it out instead)');
  if (level.hint !== undefined && words(level.hint) > MAX_HINT_WORDS) add(`hint must be at most ${MAX_HINT_WORDS} words`);

  const { match } = level;
  if (!isInt(match.maxRounds) || match.maxRounds < 1) add(`round limit ${match.maxRounds} is not a whole number from 1`);
  for (const [who, n] of [['player', match.playerPatience], ['enemy', match.enemyPatience]] as const) {
    if (!isInt(n) || n < MIN_PEEK_PATIENCE || n > MAX_PEEK_PATIENCE) {
      add(`${who} patience ${n} is outside ${MIN_PEEK_PATIENCE} to ${MAX_PEEK_PATIENCE}`);
    }
  }
  for (const [who, head] of [['player', match.playerHead], ['enemy', match.enemyHead]] as const) {
    if (head !== null && !(isInt(head) && head >= 0 && head < BOARD_SIZE)) {
      add(`${who} start cell ${head} is not on the board (0 to ${BOARD_SIZE - 1})`);
    }
  }
  checkBelt(match.enemyBelt, 'enemy belt', add);

  if (level.allowed.length === 0) add('allowed is empty');
  if (new Set(level.allowed).size !== level.allowed.length) add('allowed lists a sticker twice');
  for (const t of level.allowed) if (!isStickerType(t)) add(`allowed has an unknown sticker "${t}"`);
  // A level that unlocks a sticker does not allow it: the sticker is the reward for winning (requirement 5.4), so the
  // player cannot use it here. Which stickers a level may allow is checked across the whole list (levels.test.ts).
  if (new Set(level.unlocks).size !== level.unlocks.length) add('unlocks lists a sticker twice');
  for (const t of level.unlocks) {
    if (!isStickerType(t)) add(`unlocks has an unknown sticker "${t}"`);
    if (level.allowed.includes(t)) add(`unlocks ${t}, which this level already allows`);
  }

  for (const [label, belt] of [['start belt', level.startBelt], ['solution', level.solution]] as const) {
    checkBelt(belt, label, add);
    for (const entry of belt) {
      if (!level.allowed.includes(entry.type)) add(`${label} uses ${entry.type}, which is not allowed`);
    }
  }

  const goal = level.starGoal;
  if (goal !== undefined) {
    if (!level.allowed.includes(goal.sticker)) add(`star goal uses ${goal.sticker}, which is not allowed`);
    if (!isInt(goal.withinRounds) || goal.withinRounds < 1 || goal.withinRounds > match.maxRounds) {
      add(`star goal round ${goal.withinRounds} is outside 1 to the round limit ${match.maxRounds}`);
    }
  }
  if (!isInt(level.par.rounds) || level.par.rounds < 1) add(`par rounds ${level.par.rounds} is not a whole number from 1`);
  if (level.par.beltLength !== level.solution.length) {
    add(`par belt length ${level.par.beltLength} differs from the solution's ${level.solution.length}`);
  }

  // Ask the engine to place both Critters: this catches overlapping starts and any belt it rejects.
  // Only worth doing when the plain checks above found nothing wrong with the inputs it uses.
  if (problems.length === 0) {
    for (const [label, belt] of [['start belt', level.startBelt], ['solution', level.solution]] as const) {
      const built = buildLessonState(match, belt);
      if (!built.ok) add(`the engine refuses the match with the ${label} (${built.error.code})`);
    }
    // The player may build any belt of 2 to 6 stickers (a Critter of that many tiles), so every size must start without
    // landing on the enemy; the engine refuses an overlap, which would leave the belt editor unable to add a sticker.
    const first = level.allowed[0];
    if (first !== undefined) {
      for (let length = MIN_BELT_LENGTH; length <= MAX_BELT_LENGTH; length++) {
        const belt: BeltEntry[] = Array.from({ length }, () => ({ type: first, direction: getSticker(first).direction }));
        const built = buildLessonState(match, belt);
        if (!built.ok) add(`a belt of ${length} stickers cannot start (${built.error.code}): the Critters would overlap`);
      }
    }
  }
  return problems;
}

function checkBelt(belt: readonly BeltEntry[], label: string, add: (text: string) => void): void {
  if (belt.length < MIN_BELT_LENGTH || belt.length > MAX_BELT_LENGTH) {
    add(`${label} has ${belt.length} stickers, it needs ${MIN_BELT_LENGTH} to ${MAX_BELT_LENGTH}`);
  }
  for (const entry of belt) {
    if (!isStickerType(entry.type)) add(`${label} has an unknown sticker "${entry.type}"`);
    if (!isDirection(entry.direction)) add(`${label} has an unknown direction "${entry.direction}"`);
  }
}
