import { describe, expect, it } from 'vitest';
import { env, hold, pitchRange, recipeEnd, recipePeak, recipeProblems, voiceEnd } from './recipes';
import type { Recipe, Voice } from './recipes';

const tone = (over: Partial<Voice> = {}): Voice => ({
  wave: 'sine',
  freq: hold(440, 0.2),
  gain: env('linear', [0, 0.4], [0.2, 0]),
  delay: 0,
  ...over,
});

const recipe = (over: Partial<Recipe> = {}): Recipe => ({ voices: [tone()], duration: 0.2, peak: 0.4, ...over });

describe('recipeEnd', () => {
  it('is the latest voice end, including delays', () => {
    const r = recipe({ voices: [tone(), tone({ delay: 0.3 })], duration: 0.5 });
    expect(voiceEnd(r.voices[1] as Voice)).toBeCloseTo(0.5);
    expect(recipeEnd(r)).toBeCloseTo(0.5);
  });
});

describe('recipePeak', () => {
  it('is the highest gain of a single voice', () => {
    expect(recipePeak(recipe())).toBeCloseTo(0.4);
  });

  it('sums voices that overlap', () => {
    const r = recipe({ voices: [tone(), tone({ wave: 'triangle' })] });
    expect(recipePeak(r)).toBeCloseTo(0.8);
  });

  it('does not sum voices that do not overlap in time', () => {
    const r = recipe({ voices: [tone(), tone({ delay: 0.3 })], duration: 0.5 });
    expect(recipePeak(r)).toBeCloseTo(0.4);
  });

  it('finds an overlap in the middle of a ramp, not only at the first points', () => {
    const late = tone({ delay: 0.1, gain: env('linear', [0, 0.4], [0.2, 0]) });
    const r = recipe({ voices: [tone(), late], duration: 0.3 });
    // At 0.1 s: first voice has fallen to 0.2, second starts at 0.4.
    expect(recipePeak(r)).toBeCloseTo(0.6);
  });
});

describe('pitchRange', () => {
  it('spans every tonal voice and every point', () => {
    const r = recipe({
      voices: [tone({ freq: env('exp', [0, 300], [0.2, 900]) }), tone({ freq: hold(1200, 0.2) })],
    });
    expect(pitchRange(r)).toEqual({ min: 300, max: 1200 });
  });

  it('ignores noise, and is null when there is only noise', () => {
    const noise = tone({ wave: 'noise', filter: { type: 'lowpass', freq: hold(800, 0.2), q: 1 } });
    expect(pitchRange(recipe({ voices: [noise] }))).toBeNull();
  });
});

describe('recipeProblems', () => {
  it('accepts a sound recipe', () => {
    expect(recipeProblems(recipe())).toEqual([]);
  });

  it('rejects no voices and too many voices', () => {
    expect(recipeProblems(recipe({ voices: [] })).length).toBeGreaterThan(0);
    const seven = Array.from({ length: 7 }, (_, i) => tone({ delay: i * 0.01 }));
    expect(recipeProblems(recipe({ voices: seven, duration: 1, peak: 0.4 })).join()).toContain('1 to 6 voices');
  });

  it('rejects a duration that ends before the last voice', () => {
    expect(recipeProblems(recipe({ duration: 0.1 })).join()).toContain('ends before');
  });

  it('rejects tonal frequencies outside the range', () => {
    expect(recipeProblems(recipe({ voices: [tone({ freq: hold(60, 0.2) })] })).join()).toContain('Hz outside');
    expect(recipeProblems(recipe({ voices: [tone({ freq: hold(7000, 0.2) })] })).join()).toContain('Hz outside');
  });

  it('rejects unfiltered noise but accepts filtered noise', () => {
    expect(recipeProblems(recipe({ voices: [tone({ wave: 'noise' })] })).join()).toContain('noise must be filtered');
    const filtered = tone({ wave: 'noise', filter: { type: 'bandpass', freq: hold(900, 0.2), q: 2 } });
    expect(recipeProblems(recipe({ voices: [filtered] }))).toEqual([]);
  });

  it('rejects gains above the per-voice ceiling and sums above the total ceiling', () => {
    const loud = tone({ gain: env('linear', [0, 0.9], [0.2, 0]) });
    expect(recipeProblems(recipe({ voices: [loud], peak: 0.9 })).join()).toContain('outside 0..0.8');
    const stacked = [tone({ gain: env('linear', [0, 0.7], [0.2, 0]) }), tone({ gain: env('linear', [0, 0.7], [0.2, 0]) })];
    expect(recipeProblems(recipe({ voices: stacked, peak: 1.4 })).join()).toContain('summed gain');
  });

  it('rejects exponential curves that touch zero, and times that go backwards', () => {
    const zero = tone({ gain: env('exp', [0, 0.4], [0.2, 0]) });
    expect(recipeProblems(recipe({ voices: [zero] })).join()).toContain('above 0');
    const back = tone({ gain: env('linear', [0.2, 0.4], [0.1, 0]) });
    expect(recipeProblems(recipe({ voices: [back] })).join()).toContain('backwards');
  });

  it('rejects a declared peak that does not match the recipe', () => {
    expect(recipeProblems(recipe({ peak: 0.7 })).join()).toContain('declared peak');
  });
});
