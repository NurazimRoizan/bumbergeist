import type { BeltEntry, Direction, StickerType } from '../core';
import type { LessonMatch } from './lessonMatch';

/**
 * The five lessons' opponents and belts (tutorial requirement 11, decisions D62 to D66), found by running the real
 * engine over every enemy start cell, facing, direction and round limit, and kept here as data. Each lesson has a
 * START belt (what the child begins with) and a FIXED belt (what the child ends up with). The reasoning:
 *
 * - The Peek's direction is a SWEEP ORDER, not an aim: its cursor walks the board in reading order, left and right
 *   row by row, up and down column by column. So "turn it down" works because the quiet enemy sits below the player
 *   (the player starts in the middle of the board, cell 27, `PLAYER_START`; the camera looks from the front).
 * - Mega Bonk reaches only 3 tiles. Peek Hop and Bonk alone cannot win Level 1 (the enemy starts 5 tiles away),
 *   which is why the lessons use opponents of their own instead of the four presets (D62, D63).
 * - The quiet enemy peeks with Dizzy Peek only, so it never spots the player (a hit would steal the player's lock)
 *   and never moves. It is three stickers long, so on tiles it beats a two-sticker player (3 against 2).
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
    // Enemy head 44 (row 6, column 5) facing up, two rows below the player. Only turning the Peek DOWN finds it
    // within 12 rounds: spotted and bonked on turn 8.
    match: { enemyBelt: SPIN3, enemyHead: 44, enemyFacing: 'UP', enemyPatience: 8, playerFacing: 'LEFT', playerHead: PLAYER_START, playerPatience: 8, maxRounds: 12 },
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
    // Enemy head 57 facing left, six stickers long, along the bottom row (columns 2 to 7). Far Peek (its default
    // direction, Right) spots it, but it is more than 3 tiles away, so the Bonk whiffs ("too far") until a Chase Hop,
    // added at the end of the belt, walks the Critter closer: bonk on turn 14. The enemy is six tiles long on purpose:
    // with a three-tile enemy a Clone Egg also won (on tiles, 6 against 3). Now no other sticker wins (asserted).
    match: { enemyBelt: SPIN6, enemyHead: 57, enemyFacing: 'LEFT', enemyPatience: 8, playerFacing: 'LEFT', playerHead: PLAYER_START, playerPatience: 8, maxRounds: 8 },
    startBelt: [e('PEEK_FAR', 'RIGHT'), e('BONK_HAMMER')],
    fixedBelt: [e('PEEK_FAR', 'RIGHT'), e('BONK_HAMMER'), e('BOOT_CHASE')],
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
    // The enemy hunts: Peek, Chase Hop, Mega Bonk, starting at head 59 facing left (bottom row). The start belt gets
    // bonked on turn 5. With a Hidey Shell added, the spot is wiped and the Critter cannot be spotted while it hides:
    // the player bonks first, on turn 12. Swapping the Shell for any other sticker loses (asserted). This lesson is
    // the reason the player starts at cell 27: of the four middle cells, only 26 and 27 give a hunter layout that works.
    match: {
      enemyBelt: [e('PEEK_HOP', 'DOWN'), e('BOOT_CHASE'), e('BONK_HAMMER')],
      enemyHead: 59,
      enemyFacing: 'LEFT',
      enemyPatience: 8,
      playerFacing: 'LEFT',
      playerHead: PLAYER_START,
      playerPatience: 8,
      maxRounds: 20,
    },
    startBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER')],
    fixedBelt: [e('PEEK_HOP', 'DOWN'), e('BONK_HAMMER'), e('SHELL_HIDE')],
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
