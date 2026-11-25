import { COACH_STEPS } from './coachModel';
import type { CoachStep } from './coachModel';

/**
 * The tour card. It never covers or blocks the control it points at: the screen marks that control (through
 * `data-coach` on the screen's root, see darwin.css), and the card sits above the panels.
 */
export function Coach({ step, onNext, onSkip }: { step: CoachStep; onNext: () => void; onSkip: () => void }) {
  const index = COACH_STEPS.findIndex((entry) => entry.id === step);
  const last = index === COACH_STEPS.length - 1;
  return (
    <aside className="darwin-tour" aria-label="Quick tour">
      <p className="darwin-tour__count">
        Quick tour, step {index + 1} of {COACH_STEPS.length}
      </p>
      <p className="darwin-tour__text" aria-live="polite">
        {COACH_STEPS[index]?.text}
      </p>
      <div className="darwin-tour__buttons">
        <button type="button" className="nb-button" onClick={onNext}>
          {last ? 'Finish the tour' : 'Next'}
        </button>
        <button type="button" className="nb-button" onClick={onSkip}>
          Skip the tour
        </button>
      </div>
    </aside>
  );
}
