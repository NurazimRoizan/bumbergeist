import { useState } from 'react';
import { LevelButton } from './LevelButton';
import { LevelsSheet } from './LevelsSheet';
import { LockChip } from './LockChip';
import { RoundProgress } from './RoundProgress';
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
      <ThemeToggle />
      <LevelsSheet open={levelsOpen} onClose={() => setLevelsOpen(false)} />
    </header>
  );
}
