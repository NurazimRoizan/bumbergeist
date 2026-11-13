import { useState } from 'react';
import { LevelButton } from './LevelButton';
import { LevelsSheet } from './LevelsSheet';
import { LockChip } from './LockChip';
import { RoundProgress } from './RoundProgress';
import { TerritoryBar } from './TerritoryBar';

/** Level button (opens the Levels sheet), round progress, territory bar and the "spotted" chip. */
export function Header() {
  const [levelsOpen, setLevelsOpen] = useState(false);

  return (
    <header className="header">
      <LevelButton onOpen={() => setLevelsOpen(true)} />
      <RoundProgress />
      <TerritoryBar />
      <LockChip />
      <LevelsSheet open={levelsOpen} onClose={() => setLevelsOpen(false)} />
    </header>
  );
}
