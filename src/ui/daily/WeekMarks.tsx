import { Check, X } from '@phosphor-icons/react';
import type { WeekMark } from '../../daily/weekMarks';

/**
 * The last seven days as small round marks (daily-puzzle requirements 4.2 and 6.2). A won day is a filled circle with a
 * check and its stars as a number, a missed day has a cross, today has a heavier ring; the state is also in the text
 * label of each mark ("Monday, won, 3 stars"), so colour and shape are never the only signal.
 */
export function WeekMarks({ marks }: { marks: readonly WeekMark[] }) {
  return (
    <ol className="week-marks" aria-label="The last seven days">
      {marks.map((mark) => (
        <li
          key={`${mark.date.year}-${mark.date.month}-${mark.date.day}`}
          className={`week-marks__day week-marks__day--${mark.status}${mark.isToday ? ' week-marks__day--today' : ''}`}
          aria-label={mark.label}
        >
          <span className="week-marks__circle" aria-hidden="true">
            {mark.status === 'won' && <Check size={18} weight="bold" />}
            {mark.status === 'missed' && <X size={16} weight="bold" />}
          </span>
          <span className="week-marks__letter" aria-hidden="true">
            {mark.letter}
          </span>
        </li>
      ))}
    </ol>
  );
}