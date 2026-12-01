import { DEFAULT_SOUND_SETTINGS } from '../../audio/soundSettings';
import type { VolumeLevel } from '../../audio/soundSettings';
import { resetSavedData } from '../../store/resetSavedData';
import type { EnumerableStorage } from '../../store/resetSavedData';
import { DEFAULT_THEME_ID } from '../theme/themes';
import type { ThemeId } from '../theme/themes';

/** The stores and storage the reset touches, passed in so the order can be tested without a browser. */
export interface ResetDeps {
  /** The tutorial: back to no lessons done, without putting anything back on the board (	utorialController.reset). */
  tutorial: { reset(): void };
  /**
   * The campaign store: no progress in memory, no level (`campaignStore.reset`), then level 1 on the board
   * (`startNext`, D115); its saved key is cleared below.
   */
  campaign: { reset(): void; startNext(): boolean };
  /** The daily puzzle store: no streak or today's attempt in memory (`dailyStore.reset`); its saved key is cleared below. */
  daily: { reset(): void };
  /** Darwin 1961: the game is dropped and the programs, setup and intro flag go back to first launch; keys cleared below. */
  darwin: { reset(): void };
  settings: { resetSettings(): void };
  theme: { setTheme(id: ThemeId): void };
  sound: { setMuted(muted: boolean): void; setVolume(level: VolumeLevel): void; setAmbience(on: boolean): void };
  screen: { goHome(): void };
  storage: EnumerableStorage | null | undefined;
}

/**
 * Puts the app back to its first-launch state (home-and-settings requirement 4.3): campaign level 1, the default theme,
 * the default sound settings, no saved level or light level, the home screen. The in-memory stores are reset
 * FIRST, because they save themselves on every change; the saved keys are cleared LAST, so nothing is written
 * back after the clear. Only `bumbergeist.` keys are touched (`resetSavedData`). Never throws on a blocked storage.
 *
 * @returns how many saved keys were removed.
 */
export function resetApp({ tutorial, campaign, daily, darwin, settings, theme, sound, screen, storage }: ResetDeps): number {
  // First: a running lesson would otherwise take the change of board below for the player leaving it.
  tutorial.reset();
  daily.reset();
  darwin.reset();
  // Then the campaign: no progress, so the next level to beat is level 1 (D115).
  campaign.reset();
  campaign.startNext();
  settings.resetSettings();
  theme.setTheme(DEFAULT_THEME_ID);
  sound.setMuted(DEFAULT_SOUND_SETTINGS.muted);
  sound.setVolume(DEFAULT_SOUND_SETTINGS.volume);
  sound.setAmbience(DEFAULT_SOUND_SETTINGS.ambience);
  screen.goHome();
  return resetSavedData(storage);
}
