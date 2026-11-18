import { useState } from 'react';
import { LevelButton } from './LevelButton';
import { LevelsSheet } from './LevelsSheet';
import { LockChip } from './LockChip';
import { RoundProgress } from './RoundProgress';
import { HomeButton, SettingsButton } from './HeaderButtons';
import { SoundToggle } from './SoundToggle';
import { TerritoryBar } from './TerritoryBar';
import { ThemeToggle } from './theme/ThemeToggle';

/** Home, level button (opens the Levels sheet), round progress, territory bar, the "spotted" chip, the sound and theme switches and Settings. */
export function Header() {
  const [levelsOpen, setLevelsOpen] = useState(false);

  return (
    <header className="header">
      <HomeButton />
      <LevelButton onOpen={() => setLevelsOpen(true)} />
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
      <LevelsSheet open={levelsOpen} onClose={() => setLevelsOpen(false)} />
    </header>
  );
}
