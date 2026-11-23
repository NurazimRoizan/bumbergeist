import { House } from '@phosphor-icons/react';
import { useEffect, useMemo } from 'react';
import { getAudio } from '../../audio';
import { useDailyStore } from '../../daily/dailyRuntime';
import { dateKey } from '../../daily/dates';
import { weekMarks } from '../../daily/weekMarks';
import { useScreenStore } from '../../store/screenStore';
import { useThemeStore } from '../../store/themeStore';
import { ArenaAtmosphere, ArenaBackdrop } from '../backdrop/ArenaBackdrop';
import { DailyCard } from './DailyCard';
import { DAILY_NAME } from './dailyCopy';

/**
 * The Daily screen (daily-puzzle requirement 4.2, decisions D100, D103, D107, D108): the game's sky behind a header with
 * the Home button and a card with today's puzzle. No hint and no reward beyond the streak and the stars. It reads the
 * date again when it opens, so it never shows yesterday's puzzle.
 */
export function DailyScreen() {
  const puzzle = useDailyStore((s) => s.puzzle);
  const today = useDailyStore((s) => s.today);
  const status = useDailyStore((s) => s.status);
  const streak = useDailyStore((s) => s.streak);
  const saved = useDailyStore((s) => s.saved);
  const themeId = useThemeStore((s) => s.themeId);
  const goHome = useScreenStore((s) => s.goHome);
  const goGame = useScreenStore((s) => s.goGame);

  useEffect(() => {
    useDailyStore.getState().refresh();
  }, []);

  const marks = useMemo(() => weekMarks(saved, today), [saved, today]);
  const stars = saved.history.find((entry) => entry.date === dateKey(today))?.stars ?? 0;

  const play = (): void => {
    if (!useDailyStore.getState().start()) return;
    getAudio().play('playStart'); // after the edit, which cancels pending sounds
    goGame();
  };

  return (
    <div className="daily">
      <ArenaBackdrop followGameScreen={false} />
      <ArenaAtmosphere followGameScreen={false} />
      <header className="daily__header">
        <button type="button" className="nb-button icon-button daily__home" aria-label="Home" onClick={goHome}>
          <House size={28} weight="bold" aria-hidden="true" />
        </button>
        <h1 className="daily__title">{DAILY_NAME}</h1>
      </header>
      <main className="daily__main">
        {puzzle === null ? (
          <p className="daily__empty">No puzzle today. Come back tomorrow!</p>
        ) : (
          <DailyCard puzzle={puzzle} today={today} status={status} stars={stars} streak={streak} marks={marks} themeId={themeId} onPlay={play} />
        )}
      </main>
    </div>
  );
}