import { isLevelId } from '../../store/settingsStore';
import type { PresetLevelId } from '../../store/settingsStore';
import type { ActiveOpponentId, OpponentId } from '../../store/useGameStore';

/** The slice of the game store this module uses. */
export interface GameLevelLike {
  getState(): { readonly opponentId: ActiveOpponentId; selectOpponent(id: OpponentId): void };
  subscribe(listener: (state: { readonly opponentId: ActiveOpponentId }, previous: { readonly opponentId: ActiveOpponentId }) => void): () => void;
}

/** The slice of the settings store this module uses. */
export interface SettingsLevelLike {
  getState(): { readonly lastLevel: PresetLevelId | null; setLastLevel(level: PresetLevelId | null): void };
}

/**
 * Play opens the last of the four levels (decisions D46 and D53), Level 1 the first time. Call once at startup,
 * before anything is drawn; a saved level that is already the current one changes nothing.
 */
export function restoreLastLevel(game: GameLevelLike, settings: SettingsLevelLike): void {
  const saved = settings.getState().lastLevel;
  if (saved !== null && saved !== game.getState().opponentId) game.getState().selectOpponent(saved);
}

/**
 * Remembers every change of level. The Custom Sandbox is never remembered (D53), so the saved level stays the
 * last of the four. Returns the unsubscribe function.
 */
export function trackLastLevel(game: GameLevelLike, settings: SettingsLevelLike): () => void {
  return game.subscribe((state, previous) => {
    if (state.opponentId === previous.opponentId) return;
    if (isLevelId(state.opponentId)) settings.getState().setLastLevel(state.opponentId);
  });
}
