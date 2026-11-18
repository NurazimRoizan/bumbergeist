import { useSettingsSheetStore } from '../../store/settingsSheetStore';
import { BottomSheet } from '../BottomSheet';
import { SECTIONS } from './sections';

/**
 * The settings sheet (home-and-settings requirement 3): the game's `BottomSheet` (a native dialog, a bottom sheet
 * on portrait phones and a centered card elsewhere, with a 48 px Close button, Escape and a tap outside), holding
 * one section per entry of `SECTIONS`. Every control applies at once; there is no Save button. It is mounted
 * once, by the shell, and opened from the home screen and the game header through `settingsSheetStore`.
 */
export function SettingsSheet() {
  const open = useSettingsSheetStore((s) => s.open);
  const closeSheet = useSettingsSheetStore((s) => s.closeSheet);

  return (
    <BottomSheet open={open} onClose={closeSheet} title="Settings">
      <div className="settings">
        {SECTIONS.map(({ id, title, Component }) => (
          <section key={id} className="settings__section" aria-labelledby={`settings-${id}`}>
            <h3 id={`settings-${id}`} className="settings__heading">
              {title}
            </h3>
            <Component />
          </section>
        ))}
      </div>
    </BottomSheet>
  );
}
