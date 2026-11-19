import { LESSON_PLANS } from './tutorialBelts';
import type { LessonId, LessonPlan } from './tutorialBelts';
import { LESSON_1_STEPS, LESSON_2_STEPS, LESSON_3_STEPS, LESSON_4_STEPS, LESSON_5_STEPS } from './tutorialScript';
import type { TutorialStep } from './tutorialScript';

/**
 * A lesson is its plan (`tutorialBelts.ts`: opponent, start belt, fixed belt, proved against the engine) plus its
 * script (`tutorialScript.ts`). This module joins the two (tutorial task 7.1).
 */
const SCRIPTS: Readonly<Record<LessonId, readonly TutorialStep[]>> = {
  'spot-and-bonk': LESSON_1_STEPS,
  'far-away': LESSON_2_STEPS,
  'close-by': LESSON_3_STEPS,
  'make-more': LESSON_4_STEPS,
  hide: LESSON_5_STEPS,
};

const isLessonId = (id: string): id is LessonId => Object.prototype.hasOwnProperty.call(SCRIPTS, id);

/** The script of a lesson, or an empty list for an unknown id. */
export const stepsFor = (lessonId: string): readonly TutorialStep[] => (isLessonId(lessonId) ? SCRIPTS[lessonId] : []);

export const findPlan = (lessonId: string): LessonPlan | undefined => LESSON_PLANS.find((plan) => plan.id === lessonId);

/** The lesson after `lessonId` that has a script, or null at the end of the course. */
export const nextLessonId = (lessonId: string): string | null => {
  const index = LESSON_PLANS.findIndex((plan) => plan.id === lessonId);
  if (index === -1) return null;
  return LESSON_PLANS.slice(index + 1).find((plan) => stepsFor(plan.id).length > 0)?.id ?? null;
};
