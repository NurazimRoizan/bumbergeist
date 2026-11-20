import type { BeltEntry, StickerType } from '../core';
import type { LessonMatch } from '../store/lessonMatch';

/**
 * What a campaign level is (campaign requirement 1.1, decision D79): plain data. The match settings are the same
 * `LessonMatch` the tutorial lessons use (enemy belt, start cells, facings, patience, round limit), so one rebuild
 * in the game store serves lessons and levels, and the level lab can run either with the same engine call.
 * Pure types: no React, no stores, no Three.js.
 */

/**
 * What a level is there to teach: a sticker, or an idea (which way to look, a bigger or faster enemy, the order of the
 * stickers, the board looping at its edges, or making do with fewer stickers), or nothing (a plain test of skill).
 */
export type LevelIdea = StickerType | 'direction' | 'size' | 'speed' | 'order' | 'edge' | 'limits';

export interface CampaignLevel {
  /** Stable, saved in progress, for example `'C1-1'`. */
  readonly id: string;
  /** 1-based chapter. */
  readonly chapter: number;
  /** 1-based, global across chapters. */
  readonly number: number;
  /** At most 3 words, theme-neutral (D14). */
  readonly name: string;
  /** At most 12 words, theme-neutral, never says an opponent is unbeatable. */
  readonly blurb: string;
  readonly teaches: LevelIdea | null;
  /** The enemy and the match settings. Levels 1 to 4 build this from the core presets, they do not copy them. */
  readonly match: LessonMatch;
  /** The stickers the player may put on the belt in this level. */
  readonly allowed: readonly StickerType[];
  /**
   * Stickers unlocked the first time this level is won: the reward, usable from the next level on. A level never
   * allows what it unlocks (`allowed` holds the starter stickers and what earlier levels unlocked; `levels.test.ts`
   * checks it).
   */
  readonly unlocks: readonly StickerType[];
  /** The belt the level opens with (the first time). */
  readonly startBelt: readonly BeltEntry[];
  /** A belt that wins; it proves the level can be won and sets the par. */
  readonly solution: readonly BeltEntry[];
  /** What `solution` produces. A test recomputes it from the engine, so a changed rule fails loudly. */
  readonly par: { readonly rounds: number; readonly beltLength: number; readonly reason: 'KNOCKOUT' | 'TIME_LIMIT' };
  /** One sentence shown after two losses, optional (open question 6). */
  readonly hint?: string;
  /** True when the start belt may already win (the first level of a chapter). */
  readonly gift?: boolean;
  /**
   * True when the level is built so that the default belt order (Peek, Bonk, Clone Egg) loses with every direction
   * and the player must re-order the stickers to win (D82). `levels.test.ts` proves it with the engine.
   */
  readonly reorder?: boolean;
  /**
   * The sticker the PREVIOUS level unlocked, when this is the first level after it (D85). The level is built so that a
   * belt using that sticker wins about as often as one without it (or the best knockout is no slower), and the
   * solution uses it: the new sticker is a reward, never a requirement.
   */
  readonly practices?: StickerType;
  /**
   * True for the "over the edge" level: the enemy's first kill of the start belt is a Bonk that only lands because the
   * board loops round an edge, so the player notices that it can be done. Proved by `levels.test.ts`.
   */
  readonly wrap?: boolean;
  /**
   * A 3-star goal of this level (D90): win with `sticker` on the belt by round `withinRounds`. Without it, 3 stars is
   * a knockout within `par.rounds`. `levels.test.ts` proves the solution meets the goal.
   */
  readonly starGoal?: StarGoal;
}

/** A level's own 3-star challenge: use this sticker and win by this round (D90). */
export interface StarGoal {
  readonly sticker: StickerType;
  readonly withinRounds: number;
}

/** A group of levels with one theme of ideas (campaign glossary). */
export interface Chapter {
  readonly number: number;
  /** At most 3 words, theme-neutral. */
  readonly name: string;
}
