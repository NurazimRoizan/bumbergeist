import type { Critter, SimulationState, Sticker, StickerType, VisualEffect } from '../types';

export interface RuleOutcome {
  /** True when the active Critter's turn ends after this Step. */
  turnEnds: boolean;
  effect: VisualEffect;
}

/**
 * A sticker rule. Receives the PRIVATE working copy of the state (already
 * cloned by the step function) and may mutate it. Rules never touch `pc`
 * (the step function advances it) and never rotate the turn queue.
 * `slot` is the belt slot being run; directional stickers read its direction.
 */
export type RuleFn = (state: SimulationState, critter: Critter, slot: Sticker) => RuleOutcome;

export type RuleTable = Readonly<Record<StickerType, RuleFn>>;
