/**
 * The first-run tour (spec `darwin-playable`, requirement 1.4, design 7.6): four steps, each pointing at a real
 * control, each finished by doing the thing it asks (or by Next). Pure, so it is unit tested.
 */

export type CoachStep = 'play' | 'build' | 'edit' | 'again';

export const COACH_STEPS: readonly { readonly id: CoachStep; readonly text: string }[] = [
  { id: 'play', text: 'Your creature and a rival are in the arena. Press Play to watch them.' },
  { id: 'build', text: 'Your creature follows a brain made of blocks. Open Build to see it.' },
  { id: 'edit', text: 'Change something: press + on "Look around", or add a block from the shelf below the brain.' },
  { id: 'again', text: 'Now go back to the Arena and press Play again, to see what your change does.' },
];

export interface CoachSignals {
  readonly running: boolean;
  readonly area: 'play' | 'build';
  /** Edits made in the workshop since the tour started. */
  readonly edits: number;
}

/** The step after `step` once `signals` show it was done, the same step when not, or null when the tour is over. */
export const coachAfter = (step: CoachStep, signals: CoachSignals): CoachStep | null => {
  switch (step) {
    case 'play':
      return signals.running ? 'build' : 'play';
    case 'build':
      return signals.area === 'build' ? 'edit' : 'build';
    case 'edit':
      return signals.edits > 0 ? 'again' : 'edit';
    case 'again':
      return signals.running ? null : 'again';
  }
};

/** The step Next moves to, or null after the last. */
export const coachNext = (step: CoachStep): CoachStep | null => {
  const index = COACH_STEPS.findIndex((entry) => entry.id === step);
  return COACH_STEPS[index + 1]?.id ?? null;
};
