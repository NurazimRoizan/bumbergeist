import { DEFAULT_FACING, DEFAULT_MAX_ROUNDS, DEFAULT_PATIENCE, OPPONENT_PRESETS, entriesOf, makeBelt } from '../core';
import type { OpponentPreset } from '../core';
import type { LessonMatch } from '../store/lessonMatch';

/**
 * The match a core preset makes, as a `LessonMatch` (decision D79): the preset's belt, the umpire's start cells
 * (null), both Critters facing left, default patience and the default 60-round limit. Campaign levels 1 to 4 and the
 * lab's preset targets build their `match` from this, so they cannot drift from `src/core/presets.ts`
 * (campaign requirement 1.2). A test checks it against the store's own `buildMatch`.
 */
export function presetMatch(preset: OpponentPreset): LessonMatch {
  return {
    enemyBelt: entriesOf(makeBelt(preset.belt)),
    enemyHead: null,
    enemyFacing: DEFAULT_FACING.ENEMY,
    enemyPatience: DEFAULT_PATIENCE.ENEMY,
    playerFacing: DEFAULT_FACING.PLAYER,
    playerHead: null,
    playerPatience: DEFAULT_PATIENCE.PLAYER,
    maxRounds: DEFAULT_MAX_ROUNDS,
  };
}

/** The preset with this level number (1 to 4), or undefined. */
export const presetByLevel = (level: number): OpponentPreset | undefined => OPPONENT_PRESETS.find((p) => p.level === level);
