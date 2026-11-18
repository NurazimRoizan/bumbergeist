import { GearSix, House } from '@phosphor-icons/react';
import { useScreenStore } from '../store/screenStore';
import { useSettingsSheetStore } from '../store/settingsSheetStore';

/**
 * Home (a house) and Settings (a gear) at the two ends of the game header (home-and-settings requirement 6.1).
 * Home goes to the home screen with no question (a deliberate tap, D45); the shell pauses a running match and the
 * game screen stays mounted, so the match is still there when the player comes back.
 */
export function HomeButton() {
  return (
    <button type="button" className="nb-button icon-button header-home" aria-label="Home" onClick={() => useScreenStore.getState().goHome()}>
      <House size={28} weight="bold" aria-hidden="true" />
    </button>
  );
}

/** Opens the settings sheet (the same one as on the home screen). */
export function SettingsButton() {
  return (
    <button
      type="button"
      className="nb-button icon-button header-settings"
      aria-label="Settings"
      aria-haspopup="dialog"
      onClick={() => useSettingsSheetStore.getState().openSheet()}
    >
      <GearSix size={28} weight="bold" aria-hidden="true" />
    </button>
  );
}
