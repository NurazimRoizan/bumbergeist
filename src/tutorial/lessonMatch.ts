import { countTiles, stepSimulation } from '../core';
import type { BeltEntry, SpeciesId, VisualEffect } from '../core';
import { buildLessonState } from '../store/lessonMatch';
import type { LessonMatch } from '../store/lessonMatch';

export { buildLessonState } from '../store/lessonMatch';
export type { LessonMatch } from '../store/lessonMatch';

export interface LessonEvent {
  /** `turnNumber` after the step. */
  readonly turn: number;
  readonly effect: VisualEffect;
  /** Which species acted (the effect's Critter id starts with P or E), or null for effects without one. */
  readonly actor: SpeciesId | null;
}

export interface LessonRun {
  readonly winner: SpeciesId | 'DRAW' | null;
  readonly reason: 'KNOCKOUT' | 'TIME_LIMIT' | null;
  readonly turns: number;
  readonly rounds: number;
  readonly playerTiles: number;
  readonly enemyTiles: number;
  readonly events: readonly LessonEvent[];
}

const MAX_STEPS = 6000;

const actorOf = (effect: VisualEffect): SpeciesId | null => {
  if (!('critterId' in effect)) return null;
  return effect.critterId.startsWith('P') ? 'PLAYER' : 'ENEMY';
};

/** Plays a whole lesson match with the pure engine and returns what happened (for tests and checks). */
export function runLesson(match: LessonMatch, playerBelt: readonly BeltEntry[]): LessonRun {
  const built = buildLessonState(match, playerBelt);
  if (!built.ok) throw new Error(`lesson belt is invalid (${built.error.code})`);
  let state = built.value;
  const events: LessonEvent[] = [];
  let reason: LessonRun['reason'] = null;
  for (let i = 0; i < MAX_STEPS && state.winner === null; i++) {
    const result = stepSimulation(state);
    state = result.nextState;
    const effect = result.eventEffect;
    if (effect.type === 'NONE') continue;
    if (effect.type === 'MATCH_END') reason = effect.reason;
    events.push({ turn: state.turnNumber, effect, actor: actorOf(effect) });
  }
  // The engine reports no end step for either kind of win, so read it off the board: a species with no tiles left
  // was knocked out; otherwise the round limit decided it.
  const playerTiles = countTiles(state, 'PLAYER');
  const enemyTiles = countTiles(state, 'ENEMY');
  if (reason === null && state.winner !== null) reason = playerTiles === 0 || enemyTiles === 0 ? 'KNOCKOUT' : 'TIME_LIMIT';
  return {
    winner: state.winner,
    reason,
    turns: state.turnNumber,
    rounds: state.roundNumber,
    playerTiles,
    enemyTiles,
    events,
  };
}
