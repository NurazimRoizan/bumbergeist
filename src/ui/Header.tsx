import { useState } from 'react';
import { LevelButton } from './LevelButton';
import { LevelsSheet } from './LevelsSheet';
import { LockChip } from './LockChip';
import { RoundProgress } from './RoundProgress';
import { HeaderMenu } from './HeaderMenu';
import { SoundToggle } from './SoundToggle';
import { TerritoryBar } from './TerritoryBar';
import { ThemeToggle } from './theme/ThemeToggle';

/** Level button (opens the Levels sheet), round progress, territory bar, the "spotted" chip and the theme switch. */
export function Header() {
  const [levelsOpen, setLevelsOpen] = useState(false);

  return (
    <header className="header">
      <LevelButton onOpen={() => setLevelsOpen(true)} />
      <RoundProgress />
      <TerritoryBar />
      <LockChip />
      {/* Sound and theme switches sit together at the right end; their size is fixed, so nothing shifts.
          On narrow screens they move into a small menu instead (decision D16); CSS shows one of the two. */}
      <div className="header__toggles">
        <SoundToggle />
        <ThemeToggle />
      </div>
      <HeaderMenu />
      <LevelsSheet open={levelsOpen} onClose={() => setLevelsOpen(false)} />
    </header>
  );
}
