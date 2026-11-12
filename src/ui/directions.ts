import type { Direction, StartFacing } from '../core';

/** Text arrows, so a direction never relies on color alone. */
export const DIRECTION_ARROW: Readonly<Record<Direction, string>> = {
  UP: '↑',
  RIGHT: '→',
  DOWN: '↓',
  LEFT: '←',
};

export const DIRECTION_WORD: Readonly<Record<Direction, string>> = {
  UP: 'up',
  RIGHT: 'right',
  DOWN: 'down',
  LEFT: 'left',
};

export const FACING_ARROW: Readonly<Record<StartFacing, string>> = {
  LEFT: DIRECTION_ARROW.LEFT,
  DOWN: DIRECTION_ARROW.DOWN,
};
