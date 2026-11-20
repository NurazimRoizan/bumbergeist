import { LevelButton } from './LevelButton';
import { LockChip } from './LockChip';
import { RoundProgress } from './RoundProgress';
import { HomeButton, SettingsButton } from './HeaderButtons';
import { SoundToggle } from './SoundToggle';
import { TerritoryBar } from './TerritoryBar';
import { ThemeToggle } from './theme/ThemeToggle';

/** Home, level button (opens the campaign map, D96), round progress, territory bar, the "spotted" chip, the sound and theme switches and Settings. */
export function Header() {
  return (
    <header className="header">
      <HomeButton />
      <LevelButton />
      <RoundProgress />
      <TerritoryBar />
      <LockChip />
      {/* Sound and theme switches sit together before the Settings button; their size is fixed, so nothing shifts.
          On phones and narrow windows they live in the settings sheet instead (CSS hides this group). */}
      <div className="header__toggles">
        <SoundToggle />
        <ThemeToggle />
      </div>
      <SettingsButton />
    </header>
  );
}
