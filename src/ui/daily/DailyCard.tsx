import { Fire, LockSimple, Play, Star } from '@phosphor-icons/react';
import { STICKER_TYPES, getSticker } from '../../core';
import type { LocalDate } from '../../daily/dates';
import { dayNumber } from '../../daily/dates';
import { puzzleToLevel, resolveRules } from '../../daily/puzzle';
import type { DailyPuzzle } from '../../daily/puzzle';
import type { DailyStatus } from '../../daily/dailyStore';
import type { WeekMark } from '../../daily/weekMarks';
import type { ThemeId } from '../theme/themes';
import { speciesName } from '../theme/themes';
import { FigureSolo } from '../banner/WinnerArt';
import { noBonkLine, threeStarLine } from '../campaign/howToWin';
import { stickerName } from '../stickerCopy';
import { DAILY_NAME, formatDailyDate } from './dailyCopy';
import { WeekMarks } from './WeekMarks';

const DIFFICULTY_WORD = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;

export interface DailyCardProps {
  puzzle: DailyPuzzle;
  today: LocalDate;
  status: DailyStatus;
  /** Stars of today's win, 0 when not won. */
  stars: 0 | 1 | 2 | 3;
  streak: number;
  marks: readonly WeekMark[];
  themeId: ThemeId;
  onPlay: () => void;
}

/**
 * The card of the Daily screen (requirement 4.2): the date, the enemy figure and the difficulty word (D104), the
 * toolbox as pictures, the belt limit as slots, the streak and the last seven days, and one big button: Play, or after
 * a win the result and Play again (practice, no change to the streak). Presentational: it reads no store.
 */
export function DailyCard({ puzzle, today, status, stars, streak, marks, themeId, onPlay }: DailyCardProps) {
  const { allowed, maxLength } = resolveRules(puzzle.rules);
  const toolbox = STICKER_TYPES.filter((type) => allowed.includes(type));
  const won = status === 'won';
  const label = won ? 'Play again' : status === 'tried' ? 'Try again' : 'Play';
  // How to win, told before the match: tiles only when Mega Bonk is not allowed, and the 3-star goal.
  const noBonk = noBonkLine({ usable: toolbox, maxRounds: puzzle.match.maxRounds, enemyName: speciesName(themeId, 'ENEMY') });
  const stars3 = threeStarLine(puzzleToLevel(puzzle));
  return (
    <section className="daily-card" aria-label={`${DAILY_NAME}, ${formatDailyDate(today)}`}>
      <div className="daily-card__top">
        <span className="daily-card__figure" aria-hidden="true">
          <FigureSolo themeId={themeId} species="ENEMY" />
        </span>
        <div className="daily-card__text">
          <p className="daily-card__date">{formatDailyDate(today)}</p>
          <p className="daily-card__number">Puzzle {dayNumber(today) + 1}</p>
          <p className="daily-card__rivals">Against the {speciesName(themeId, 'ENEMY')}</p>
          <p className={`daily-card__level daily-card__level--${puzzle.label}`}>{DIFFICULTY_WORD[puzzle.label]}</p>
        </div>
      </div>

      <div className="daily-card__rules">
        <div className="daily-card__rule">
          <p className="daily-card__heading">Stickers you can use</p>
          <ul className="daily-card__toolbox" aria-label="Stickers you can use">
            {toolbox.map((type) => (
              <li key={type} className="level-card-sheet__sticker" aria-label={stickerName(type)}>
                <span aria-hidden="true">{getSticker(type).emoji}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="daily-card__rule">
          <p className="daily-card__heading">Belt</p>
          <ol className="daily-card__slots" aria-label={`The belt holds up to ${maxLength} stickers`}>
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i} className={`daily-card__slot${i < maxLength ? '' : ' daily-card__slot--locked'}`} aria-hidden="true">
                {i >= maxLength && <LockSimple size={14} weight="bold" />}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="daily-card__goal">
        {noBonk !== null && <p className="daily-card__goal-line daily-card__goal-line--tiles">{noBonk}</p>}
        <p className="daily-card__goal-line">
          <Star size={18} weight="fill" className="level-node__star--on" aria-hidden="true" /> {stars3}
        </p>
      </div>

      <div className="daily-card__streak-row">
        <p className="daily-card__streak" aria-label={streak === 1 ? '1 day streak' : `${streak} day streak`}>
          <Fire size={28} weight="fill" aria-hidden="true" />
          <span className="daily-card__streak-number" aria-hidden="true">
            {streak}
          </span>
          <span className="daily-card__streak-word" aria-hidden="true">
            {streak === 1 ? 'day' : 'days'}
          </span>
        </p>
        <WeekMarks marks={marks} />
      </div>

      {won && (
        <p className="daily-card__result" role="status">
          <span className="daily-card__result-text">Won today!</span>
          <span className="daily-card__stars" aria-label={`${stars} of 3 stars`}>
            {[1, 2, 3].map((n) => (
              <Star key={n} size={24} weight={n <= stars ? 'fill' : 'bold'} className={n <= stars ? 'level-node__star--on' : 'level-node__star--off'} aria-hidden="true" />
            ))}
          </span>
        </p>
      )}

      <button type="button" className="nb-button nb-button--go daily__play" onClick={onPlay}>
        <Play size={30} weight="fill" aria-hidden="true" />
        <span>{label}</span>
      </button>
    </section>
  );
}