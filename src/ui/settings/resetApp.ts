import { DEFAULT_SOUND_SETTINGS } from '../../audio/soundSettings';
import type { VolumeStep } from '../../audio/soundSettings';
import { resetSavedData } from '../../store/resetSavedData';
import type { EnumerableStorage } from '../../store/resetSavedData';
import { DEFAULT_THEME_ID } from '../theme/themes';
import type { ThemeId } from '../theme/themes';

/** The stores and storage the reset touches, passed in so the order can be tested without a browser. */
export interface ResetDeps {
  game: { selectOpponent(id: 'L1'): void };
  settings: { resetSettings(): void };
  theme: { setTheme(id: ThemeId): void };
  sound: { setMuted(muted: boolean): void; setVolume(step: VolumeStep): void; setAmbience(on: boolean): void };
  screen: { goHome(): void };
  storage: EnumerableStorage | null | undefined;
}

/**
 * Puts the app back to its first-launch state (home-and-settings requirement 4.3): Level 1, the default theme,
 * the default sound settings, no saved level or light level, the home screen. The in-memory stores are reset
 * FIRST, because they save themselves on every change; the saved keys are cleared LAST, so nothing is written
 * back after the clear. Only `chompchomp.` keys are touched (`resetSavedData`). Never throws on a blocked storage.
 *
 * @returns how many saved keys were removed.
 */
export function resetApp({ game, settings, theme, sound, screen, storage }: ResetDeps): number {
  game.selectOpponent('L1');
  settings.resetSettings();
  theme.setTheme(DEFAULT_THEME_ID);
  sound.setMuted(DEFAULT_SOUND_SETTINGS.muted);
  sound.setVolume(DEFAULT_SOUND_SETTINGS.volume);
  sound.setAmbience(DEFAULT_SOUND_SETTINGS.ambience);
  screen.goHome();
  return resetSavedData(storage);
}
