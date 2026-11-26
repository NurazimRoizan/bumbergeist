import type { BeltEntry, Direction, StickerType } from '../core';
import type { LessonMatch } from './lessonMatch';

/**
 * The five lessons' opponents and belts (tutorial requirement 11, decisions D62 to D66), found by running the real
 * engine over every enemy start cell, facing, direction and round limit, and kept here as data. Each lesson has a
 * START belt (what the child begins with) and a FIXED belt (what the child ends up with). The reasoning:
 *
 * - A Peek looks at ONE tile in a straight line from the head: Frog Peek 2 tiles, Far Peek 5 tiles, in the sticker's
 *   direction, wrapping round the board edges (spec `peek-from-head`). A missed Peek repeats up to the patience. So
 *   "turn it down" works because the quiet enemy sits two tiles below the player (the player starts in the middle of
 *   the board, cell 27, `PLAYER_START`; the camera looks from the front).
 * - A hit Peek is always within Mega Bonk's reach (3 tiles: 5 steps on an 8-wide board is 3 the other way round),
 *   so a Critter that stands still never whiffs a Bonk. The lessons use opponents of their own (D62, D63).
 * - The quiet enemies (lessons 2 and 3) peek with Dizzy Peek only, so they never spot the player (a hit would steal
 *   the player's lock) and never move; lesson 1's also hops left every third turn. They are at least three stickers
 *   long, so on tiles they beat a two-sticker player.
 * - The round limit is short (10 to 14 rounds) so that a wrong belt does not win by sweeping the whole board
 *   given time; it ends on tiles with the enemy ahead.
 *
 * Every claim here is asserted against the engine in `tutorialBelts.test.ts`, which fails when a rule or a sticker
 * changes in a way that breaks a lesson (requirement 4.4).
 */

export type LessonId = 'spot-and-bonk' | 'far-away' | 'close-by' | 'make-more' | 'hide';

/** What the start belt must do wrong, so each lesson's script can name the failure (checked by the test). */
export type StartFailure =
  /** Nothing is spotted: the first Bonk fizzles with "nothing to bonk". */
  | 'nothing-spotted'
  /** The enemy is spotted, but the Bonk is too far away (it reaches 3 tiles). */
  | 'too-far'
  /** The enemy is always in its shell, so it cannot be spotted or bonked. */
  | 'hidden'
  /** The enemy spots the player and bonks it. */
  | 'bonked';

export interface LessonPlan {
  readonly id: LessonId;
  readonly name: string;
  /** The goal sentence for the lesson (theme-neutral). */
  readonly goal: string;
  /** The stickers this lesson introduces (at most two). */
  readonly teaches: readonly StickerType[];
  readonly match: LessonMatch;
  readonly startBelt: readonly BeltEntry[];
  readonly fixedBelt: readonly BeltEntry[];
  readonly startFailure: StartFailure;
  /** How the fixed belt wins. */
  readonly winReason: 'KNOCKOUT' | 'TIME_LIMIT';
}

const e = (type: StickerType, direction: Direction = 'UP'): BeltEntry => ({ type, direction });

/**
 * Where the child's Critter starts in every lesson: cell 27 (row 4, columns 4 and 5 for a two-tile Critter, facing
 * left), the middle of the board, so it is the first thing the eye finds (owner, tutorial phone test). The engine's
 * default would put it at the left edge of row 2.
 */
export const PLAYER_START = 27;

const SPIN3 = [e('PEEK_SPIN'), e('PEEK_SPIN'), e('PEEK_SPIN')];
const SPIN6 = [...SPIN3, ...SPIN3];

export const LESSON_PLANS: readonly LessonPlan[] = [
  {
    id: 'spot-and-bonk',
    name: 'Spot and bonk',
    goal: 'Knock them out!',
    teaches: ['PEEK_HOP', 'BONK_HAMMER'],
    // Enemy head 41 (row 5, columns 1 to 3) facing left. Its first sticker is a Rocket Hop Left, then Dizzy Peeks with a
    // hop left every third turn. A repeated Frog Peek sweeps down its column (2, 4, 6 tiles from the head), so only
    // the Peek turned DOWN reaches the enemy's row in time: spotted and bonked, while every other direction misses
    // until the round limit (asserted by the engine tests).
    match: { enemyBelt: [e('BOOT_SLIDE', 'LEFT'), e('PEEK_SPIN'), e('PEEK_SPIN')], enemyHead: 41, enemyFacing: 'LEFT', enemyPatience: 8, playerFacing: 'LEFT', playerHead: PLAYER_START, playerPatience: 8, maxRounds: 12 },
    startBelt: [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER')],
    fixedBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    startFailure: 'nothing-spotted',
    winReason: 'KNOCKOUT',
  },
  {
    id: 'far-away',
    name: 'Far away',
    goal: 'Knock them out!',
    teaches: ['PEEK_FAR', 'BOOT_CHASE'],
    // Enemy head 57 facing left, six stickers long, along the bottom row (columns 1 to 6). Far Peek Down looks 5, 10,
    // 15 tiles down from the head on its three tries: the third one lands on the enemy (cell 59), which is more than 3
    // tiles away, so the Bonk whiffs ("too far") until a Chase Hop, added at the end of the belt, walks the Critter
    // closer. The enemy is six tiles long so a Clone Egg does not win on tiles, and 7 rounds is too short for any
    // other sticker to win (asserted).
    match: { enemyBelt: SPIN6, enemyHead: 57, enemyFacing: 'LEFT', enemyPatience: 8, playerFacing: 'LEFT', playerHead: PLAYER_START, playerPatience: 8, maxRounds: 7 },
    startBelt: [e('PEEK_FAR', 'DOWN'), e('BONK_HAMMER')],
    fixedBelt: [e('PEEK_FAR', 'DOWN'), e('BONK_HAMMER'), e('BOOT_CHASE')],
    startFailure: 'too-far',
    winReason: 'KNOCKOUT',
  },
  {
    id: 'close-by',
    name: 'Close by',
    goal: 'Knock them out!',
    teaches: ['PEEK_SPIN', 'BOOT_SLIDE'],
    // Enemy head 44 facing left, two rows below the player. Dizzy Peek only checks the four touching tiles, so the
    // Rocket Hop must first walk DOWN next to it. Peek patience 1 so the Dizzy Peek does not waste 8 turns
    // re-checking (a sandbox setting the engine already has). Bonk on turn 8. Rocket Hop's default direction is LEFT.
    match: { enemyBelt: SPIN3, enemyHead: 44, enemyFacing: 'LEFT', enemyPatience: 8, playerFacing: 'LEFT', playerHead: PLAYER_START, playerPatience: 1, maxRounds: 10 },
    startBelt: [e('BOOT_SLIDE', 'LEFT'), e('PEEK_SPIN'), e('BONK_HAMMER')],
    fixedBelt: [e('BOOT_SLIDE', 'DOWN'), e('PEEK_SPIN'), e('BONK_HAMMER')],
    startFailure: 'nothing-spotted',
    winReason: 'KNOCKOUT',
  },
  {
    id: 'make-more',
    name: 'Make more',
    goal: 'Get more tiles!',
    teaches: ['CLONE_EGG'],
    // The enemy sits in its shell every turn (head 5, top row, right), so it can never be spotted or bonked. The only
    // way to win is more tiles when round 10 ends: a Clone Egg (default direction RIGHT) hatches a baby, 6 against 3.
    match: {
      enemyBelt: [e('SHELL_HIDE'), e('SHELL_HIDE'), e('SHELL_HIDE')],
      enemyHead: 5,
      enemyFacing: 'LEFT',
      enemyPatience: 8,
      playerFacing: 'LEFT',
      playerHead: PLAYER_START,
      playerPatience: 8,
      maxRounds: 10,
    },
    startBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    fixedBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER'), e('CLONE_EGG', 'RIGHT')],
    startFailure: 'hidden',
    winReason: 'TIME_LIMIT',
  },
  {
    id: 'hide',
    name: 'Hide!',
    goal: 'Stay safe and win!',
    teaches: ['SHELL_HIDE'],
    // The enemy hunts: Far Peek Left, Mega Bonk, Chase Hop, patience 1, starting at head 48 facing left. The start belt
    // is spotted and bonked; with a Hidey Shell added, the Critter is in its shell when the enemy looks, and the
    // player's Frog Peek Right (sweeping 2, 4, ... tiles) then spots the enemy and bonks it. Swapping the Shell for
    // any other sticker loses (asserted). Found by an engine search under the head rule.
    match: {
      enemyBelt: [e('PEEK_FAR', 'LEFT'), e('BONK_HAMMER'), e('BOOT_CHASE')],
      enemyHead: 48,
      enemyFacing: 'LEFT',
      enemyPatience: 1,
      playerFacing: 'LEFT',
      playerHead: PLAYER_START,
      playerPatience: 8,
      maxRounds: 14,
    },
    startBelt: [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER')],
    fixedBelt: [e('PEEK_HOP', 'RIGHT'), e('BONK_HAMMER'), e('SHELL_HIDE')],
    startFailure: 'bonked',
    winReason: 'KNOCKOUT',
  },
];

export const planOf = (id: LessonId): LessonPlan => {
  const plan = LESSON_PLANS.find((p) => p.id === id);
  if (plan === undefined) throw new Error(`unknown lesson ${id}`);
  return plan;
};

const LESSON_1 = planOf('spot-and-bonk');
/** The player's belt when lesson 1 begins: the Peek looks the wrong way. */
export const START_BELT: readonly BeltEntry[] = LESSON_1.startBelt;
/** Lesson 1's belt once the child has turned the Peek the right way. */
export const FIXED_BELT: readonly BeltEntry[] = LESSON_1.fixedBelt;
