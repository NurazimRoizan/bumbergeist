import { Check } from '@phosphor-icons/react';
import { getSticker } from '../core';
import { BottomSheet } from '../ui/BottomSheet';
import { stickerName } from '../ui/stickerCopy';
import { startTutorial } from './entry';
import { useLessonsSheetStore } from './lessonsSheetStore';
import { LESSON_PLANS } from './tutorialBelts';
import { useTutorialStore } from './tutorialStore';

/**
 * How to play (D64): the five lessons, each startable at any time, with a tick on the finished ones and the first
 * unfinished one highlighted, as cards in the game's sheet convention (D40).
 */
export function LessonsSheet() {
  const open = useLessonsSheetStore((s) => s.open);
  const progress = useTutorialStore((s) => s.progress);
  const close = (): void => useLessonsSheetStore.getState().closeSheet();
  const nextUp = LESSON_PLANS.find((plan) => progress[plan.id] !== 'done')?.id ?? null;

  const choose = (lessonId: string): void => {
    close();
    startTutorial(lessonId);
  };

  return (
    <BottomSheet open={open} onClose={close} title="How to play">
      <ul className="lessons-sheet__list">
        {LESSON_PLANS.map((plan, i) => {
          const done = progress[plan.id] === 'done';
          const highlighted = plan.id === nextUp;
          const stickers = plan.teaches.map(stickerName).join(' and ');
          return (
            <li key={plan.id}>
              <button
                type="button"
                className={`nb-button lesson-card${highlighted ? ' lesson-card--current' : ''}`}
                aria-label={`Lesson ${i + 1}: ${plan.name}${/[.!?]$/.test(plan.name) ? '' : '.'} ${plan.goal} Learn ${stickers}.${done ? ' Done.' : ''}${highlighted ? ' Next up.' : ''}`}
                onClick={() => choose(plan.id)}
              >
                <span className="lesson-card__top" aria-hidden="true">
                  <span className="lesson-card__level">Lesson {i + 1}</span>
                  {done && <Check size={22} weight="bold" />}
                </span>
                <span className="lesson-card__name" aria-hidden="true">
                  {plan.name}
                </span>
                <span className="lesson-card__text" aria-hidden="true">
                  {plan.goal}
                </span>
                <span className="lesson-card__belt" aria-hidden="true">
                  {plan.teaches.map((type) => (
                    <span key={type}>{getSticker(type).emoji}</span>
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </BottomSheet>
  );
}
