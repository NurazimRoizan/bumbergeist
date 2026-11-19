import { describe, expect, it } from 'vitest';
import { STICKER_TYPES } from '../core';
import { lintScript, wordCount } from './scriptLint';
import { asksForTap, fillText, KNOWN_ANCHORS, LESSON_1_STEPS, LESSON_2_STEPS, LESSON_3_STEPS, LESSON_4_STEPS, LESSON_5_STEPS, MAX_LESSON_STEPS, MAX_STEP_WORDS } from './tutorialScript';
import type { TutorialStep } from './tutorialScript';

const step = (over: Partial<TutorialStep> & Pick<TutorialStep, 'id'>): TutorialStep => ({
  anchor: 'none',
  text: 'Hi!',
  picture: 'guide',
  waitFor: 'next',
  ...over,
});

describe('lesson 1 script', () => {
  it('passes the script lint', () => {
    expect(lintScript(LESSON_1_STEPS)).toEqual([]);
  });

  it('has 8 steps, within the limit (D60)', () => {
    expect(LESSON_1_STEPS).toHaveLength(8);
    expect(LESSON_1_STEPS.length).toBeLessThanOrEqual(MAX_LESSON_STEPS);
  });

  it('follows the order of D60 and has no editor Done step', () => {
    expect(LESSON_1_STEPS.map((s) => s.anchor)).toEqual([
      'none', 'territory', 'belt', 'slot-1', 'direction', 'play', 'lock-chip', 'none',
    ]);
    expect(LESSON_1_STEPS.map((s) => s.waitFor)).toEqual([
      'next', 'next', 'next', 'slotSelected:1', 'beltFixed', 'playbackStarted', 'matchFinished', 'next',
    ]);
    expect(LESSON_1_STEPS.some((s) => String(s.anchor).includes('done') || String(s.waitFor).includes('editorClosed'))).toBe(false);
  });

  it('keeps every text and nudge within the word limit', () => {
    for (const s of LESSON_1_STEPS) {
      expect(wordCount(s.text), s.id).toBeLessThanOrEqual(MAX_STEP_WORDS);
      if (s.nudge !== undefined) expect(wordCount(s.nudge), s.id).toBeLessThanOrEqual(MAX_STEP_WORDS);
    }
  });

  it('uses the approved wording (D70)', () => {
    expect(LESSON_1_STEPS.map((s) => s.text)).toEqual([
      'Help the {mine} win!',
      'More tiles wins! Or bonk them all!',
      'Your plan runs in order, then again!',
      'Tap the Peek!',
      'Make the Peek look down!',
      'Press Play and watch!',
      'Watch! It looks, then bonks.',
      'Knocked out! You win!',
    ]);
    expect(LESSON_1_STEPS.find((s) => s.id === 'point-peek')?.nudge).toBe('Not that way. Look down!');
  });

  it('has a way back for a wrong tap on a phone, and the bubble above the cross', () => {
    const step = LESSON_1_STEPS.find((s) => s.id === 'point-peek');
    expect(step?.fallbackAnchor).toBe('slot-1');
    expect(step?.bubble).toBe('above');
  });

  it('the hand only on steps where the child taps the lit control; looking steps get a breathing ring (owner)', () => {
    const lessons = [LESSON_1_STEPS, LESSON_2_STEPS, LESSON_3_STEPS, LESSON_4_STEPS, LESSON_5_STEPS];
    for (const steps of lessons) {
      for (const s of steps) {
        const tapping = asksForTap(s);
        if (s.waitFor === 'next' || s.waitFor === 'matchFinished') expect(tapping, s.id).toBe(false);
        else expect(tapping, s.id).toBe(true);
      }
    }
    expect(LESSON_1_STEPS.filter(asksForTap).map((s) => s.id)).toEqual(['tap-peek', 'point-peek', 'play']);
  });

  it('gives assists only to the steps the child has to do something in', () => {
    expect(LESSON_1_STEPS.filter((s) => s.assist !== undefined).map((s) => s.id)).toEqual(['tap-peek', 'point-peek', 'play']);
  });

  it('puts the species names in', () => {
    const names = { mine: 'Ghosts', theirs: 'Pumpkins' };
    expect(fillText('Help the {mine} win!', names)).toBe('Help the Ghosts win!');
    expect(fillText('Fight the {theirs}.', names)).toBe('Fight the Pumpkins.');
    const left = LESSON_1_STEPS.map((s) => fillText(s.text, names)).filter((t) => t.includes('{'));
    expect(left).toEqual([]);
  });
});

describe('known anchors', () => {
  it('lists each anchor once and has a card for every sticker', () => {
    expect(new Set(KNOWN_ANCHORS).size).toBe(KNOWN_ANCHORS.length);
    for (const type of STICKER_TYPES) expect(KNOWN_ANCHORS).toContain(`card-${type}`);
  });
});

describe('lintScript catches', () => {
  it('too many steps, duplicate ids and an empty script', () => {
    const many = Array.from({ length: MAX_LESSON_STEPS + 1 }, (_, i) => step({ id: `s${i}` }));
    expect(lintScript(many).join('|')).toContain('more than');
    expect(lintScript([step({ id: 'a' }), step({ id: 'a' })]).join('|')).toContain('duplicate id');
    expect(lintScript([]).join('|')).toContain('no steps');
  });

  it('long text, a long nudge and an unknown placeholder', () => {
    const long = 'one two three four five six seven eight nine';
    expect(lintScript([step({ id: 'a', text: long })]).join('|')).toContain('text has more than');
    expect(lintScript([step({ id: 'a', nudge: long })]).join('|')).toContain('nudge has more than');
    expect(lintScript([step({ id: 'a', text: 'Hi {who}' })]).join('|')).toContain('unknown placeholder');
  });

  it('an unknown anchor', () => {
    const bad = step({ id: 'a', anchor: 'editor-done' as unknown as TutorialStep['anchor'] });
    expect(lintScript([bad]).join('|')).toContain('unknown anchor');
  });

  it('a signal that comes before an earlier step\'s signal, or twice', () => {
    const late = [step({ id: 'a', waitFor: 'playbackStarted' }), step({ id: 'b', waitFor: 'beltFixed' })];
    expect(lintScript(late).join('|')).toContain('before the signal of an earlier step');
    const twice = [step({ id: 'a', waitFor: 'beltFixed' }), step({ id: 'b', waitFor: 'beltFixed' })];
    expect(lintScript(twice).join('|')).toContain('waited for twice');
  });

  it('an unknown or empty fallback anchor', () => {
    const bad = (fallbackAnchor: TutorialStep['fallbackAnchor']) => lintScript([step({ id: 'a', anchor: 'direction', fallbackAnchor })]).join('|');
    expect(bad('slot-1')).toBe('');
    expect(bad('none')).toContain('fallback anchor');
    expect(bad('editor-done' as unknown as TutorialStep['anchor'])).toContain('fallback anchor');
  });

  it('a slot step that points elsewhere, and an assist on a Next step', () => {
    expect(lintScript([step({ id: 'a', anchor: 'slot-2', waitFor: 'slotSelected:1' })]).join('|')).toContain('its own slot');
    expect(lintScript([step({ id: 'a', assist: { kind: 'play' } })]).join('|')).toContain('no assist');
  });

  it('checkpoints, steps that appear on a signal, and the last step', () => {
    const end = step({ id: 'end' });
    expect(lintScript([step({ id: 'a', checkpoint: true }), end]).join('|')).toContain('first step cannot be a checkpoint');
    expect(lintScript([step({ id: 'a', waitFor: 'beltFixed', appearOn: 'tooFar' }), end]).join('|')).toContain('only a Next step can appear');
    expect(lintScript([step({ id: 'a', waitFor: 'beltFixed' })]).join('|')).toContain('last step must be a Next step');
    expect(lintScript([step({ id: 'a', pointAt: '[data-dir="DOWN"]' }), end]).join('|')).toContain('pointAt needs an anchor');
    // The same signal may be waited for again after a checkpoint, and the order starts again there.
    const twoTries = [
      step({ id: 'a', anchor: 'play', waitFor: 'playbackStarted' }),
      step({ id: 'b', anchor: 'slot-3', waitFor: 'pickerOpened', checkpoint: true }),
      step({ id: 'c', anchor: 'play', waitFor: 'playbackStarted' }),
      end,
    ];
    expect(lintScript(twoTries)).toEqual([]);
    expect(lintScript(twoTries.map((s) => (s.id === 'b' ? { ...s, checkpoint: undefined } : s))).join('|')).toContain('comes before');
  });
});
