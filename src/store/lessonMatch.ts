import { createInitialState, makeBelt } from '../core';
import type { BeltEntry, Result, SimulationState, StartFacing } from '../core';

/**
 * The opponent and the match settings of one lesson, as plain data (decisions D62 and D63). `src/core` has no
 * preset for these, so a lesson builds its match with the same engine call the sandbox uses
 * (`createInitialState`). It lives in `src/store` because the game store builds lesson matches from it; the
 * tutorial re-exports it. Pure: no React, no stores.
 */
export interface LessonMatch {
  /** The enemy's belt (2 to 6 stickers). */
  readonly enemyBelt: readonly BeltEntry[];
  /** The enemy's start cell (its head), or null for the umpire's default. */
  readonly enemyHead: number | null;
  readonly enemyFacing: StartFacing;
  readonly enemyPatience: number;
  readonly playerFacing: StartFacing;
  /**
   * The player's start cell (its head), or null for the umpire's default (row 2, left edge). The lessons put the
   * player in the middle of the board, so the child's Critter is where the eye goes first (owner, tutorial phone test).
   */
  readonly playerHead: number | null;
  /** How many Peek misses in a row the player's Critter puts up with (1 to 16). */
  readonly playerPatience: number;
  /** The round limit: the lesson ends on tiles when it is reached. */
  readonly maxRounds: number;
}

/** A fresh match for `playerBelt` against the lesson's opponent. */
export function buildLessonState(match: LessonMatch, playerBelt: readonly BeltEntry[]): Result<SimulationState> {
  return createInitialState(
    makeBelt(playerBelt),
    makeBelt(match.enemyBelt),
    match.maxRounds,
    { PLAYER: match.playerFacing, ENEMY: match.enemyFacing },
    { PLAYER: match.playerHead, ENEMY: match.enemyHead },
    { PLAYER: match.playerPatience, ENEMY: match.enemyPatience },
  );
}