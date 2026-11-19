import { KNOWN_ANCHORS, MAX_LESSON_STEPS, MAX_STEP_WORDS } from './tutorialScript';
import type { Signal, TutorialStep } from './tutorialScript';

/**
 * The order in which the signals can happen in one try. A step may only wait for (or appear on) a signal that comes at
 * or after the signal of the step before it, so a script can never ask for something that has already gone by. A
 * `checkpoint` step starts a new try, so the order starts again there.
 */
export const SIGNAL_ORDER: readonly string[] = [
  'slotSelected',
  'pickerOpened',
  'beltFixed',
  'playbackStarted',
  'locked',
  'tooFar',
  'nothingSpotted',
  'bonked',
  'matchFinished',
  'won',
];

const kindOf = (signal: Signal): string => signal.split(':')[0] ?? signal;

/** Words in a step text; a `{placeholder}` counts as one word (it becomes one species name). */
export const wordCount = (text: string): number => text.trim().split(/\s+/).filter((word) => word !== '').length;

/**
 * Problems in one lesson's script, as readable strings (empty when the script is fine). Checks: at most
 * `MAX_LESSON_STEPS` steps, unique ids, text and nudge within `MAX_STEP_WORDS`, only known placeholders and anchors,
 * a `slotSelected:n` step points at `slot-n`, within each try the signals come in the order a match can produce them
 * and none repeats, only a step that waits for a signal has an assist, a step that appears on a signal is a Next step,
 * the first step is not a checkpoint, and the last step is a Next step (the end of the lesson).
 */
export function lintScript(steps: readonly TutorialStep[]): string[] {
  const problems: string[] = [];
  if (steps.length === 0) problems.push('the script has no steps');
  if (steps.length > MAX_LESSON_STEPS) problems.push(`more than ${MAX_LESSON_STEPS} steps (${steps.length})`);
  if (steps[0]?.checkpoint === true) problems.push('the first step cannot be a checkpoint');
  const last = steps[steps.length - 1];
  if (last !== undefined && (last.waitFor !== 'next' || last.appearOn !== undefined)) problems.push('the last step must be a Next step');

  const ids = new Set<string>();
  let seenSignals = new Set<Signal>();
  let lastRank = -1;
  const ranked = (signal: Signal, where: string): void => {
    const rank = SIGNAL_ORDER.indexOf(kindOf(signal));
    if (rank < 0) problems.push(`${where}: unknown signal "${signal}"`);
    else if (rank < lastRank) problems.push(`${where}: signal "${signal}" comes before the signal of an earlier step`);
    lastRank = Math.max(lastRank, rank);
  };

  for (const step of steps) {
    const where = `step "${step.id}"`;
    if (ids.has(step.id)) problems.push(`${where}: duplicate id`);
    ids.add(step.id);
    if (step.checkpoint === true) {
      seenSignals = new Set<Signal>();
      lastRank = -1;
    }

    for (const [label, text] of [['text', step.text], ['nudge', step.nudge]] as const) {
      if (text === undefined) continue;
      if (wordCount(text) > MAX_STEP_WORDS) problems.push(`${where}: ${label} has more than ${MAX_STEP_WORDS} words`);
      if (text.trim() === '') problems.push(`${where}: empty ${label}`);
      const unknown = (text.match(/\{[^}]*\}/g) ?? []).filter((p) => p !== '{mine}' && p !== '{theirs}');
      if (unknown.length > 0) problems.push(`${where}: unknown placeholder ${unknown.join(', ')}`);
    }

    if (!KNOWN_ANCHORS.includes(step.anchor)) problems.push(`${where}: unknown anchor "${step.anchor}"`);
    if (step.fallbackAnchor !== undefined && (step.fallbackAnchor === 'none' || !KNOWN_ANCHORS.includes(step.fallbackAnchor))) {
      problems.push(`${where}: unknown fallback anchor "${step.fallbackAnchor}"`);
    }
    if (step.pointAt !== undefined && step.anchor === 'none') problems.push(`${where}: pointAt needs an anchor`);
    if (step.alsoSpot !== undefined && (step.alsoSpot === 'none' || step.anchor === 'none' || !KNOWN_ANCHORS.includes(step.alsoSpot))) {
      problems.push(`${where}: alsoSpot needs a known anchor next to a step anchor`);
    }

    if (step.appearOn !== undefined) {
      if (step.waitFor !== 'next') problems.push(`${where}: only a Next step can appear on a signal`);
      ranked(step.appearOn, where);
    }

    if (step.waitFor === 'next') {
      if (step.assist !== undefined) problems.push(`${where}: a Next step has no assist`);
      continue;
    }
    const signal = step.waitFor;
    if (seenSignals.has(signal)) problems.push(`${where}: signal "${signal}" is waited for twice`);
    seenSignals.add(signal);
    ranked(signal, where);
    if (signal.startsWith('slotSelected:') && step.anchor !== `slot-${signal.split(':')[1] ?? ''}`) {
      problems.push(`${where}: a slot step must point at its own slot`);
    }
  }
  return problems;
}
