import { describe, expect, it } from 'vitest';
import { THEME_IDS } from '../ui/theme/themes';
import {
  CATALOG,
  CUE_NAMES,
  LONG_CUES,
  MAX_CUE_SECONDS,
  MAX_LONG_CUE_SECONDS,
  getRecipe,
} from './catalog';
import { recipeEnd, recipePeak, recipeProblems, pitchRange, TONAL_FREQ_MAX, TONAL_FREQ_MIN } from './recipes';

const ALL = CUE_NAMES.flatMap((cue) => THEME_IDS.map((theme) => ({ cue, theme, recipe: getRecipe(cue, theme) })));

describe('catalog completeness', () => {
  it('has the 23 cues (the 21 of the spec plus two enemy peek sounds)', () => {
    expect(CUE_NAMES).toHaveLength(23);
    expect(new Set(CUE_NAMES).size).toBe(23);
    expect(Object.keys(CATALOG).sort()).toEqual([...CUE_NAMES].sort());
  });

  it('has a recipe for every cue in both themes', () => {
    expect(ALL).toHaveLength(46);
    for (const { recipe } of ALL) expect(recipe.voices.length).toBeGreaterThan(0);
  });

  it('gives the two themes different sounds for every cue', () => {
    for (const cue of CUE_NAMES) {
      expect(CATALOG[cue]['spooky-dark']).not.toEqual(CATALOG[cue]['bath-light']);
    }
  });
});

describe('recipe rules', () => {
  it.each(ALL.map((x) => [`${x.cue} / ${x.theme}`, x.recipe] as const))('%s has no structural problems', (_name, recipe) => {
    expect(recipeProblems(recipe)).toEqual([]);
  });

  it('keeps every tonal pitch within bounds and every noise voice filtered', () => {
    for (const { recipe } of ALL) {
      const range = pitchRange(recipe);
      if (range) {
        expect(range.min).toBeGreaterThanOrEqual(TONAL_FREQ_MIN);
        expect(range.max).toBeLessThanOrEqual(TONAL_FREQ_MAX);
      }
      for (const voice of recipe.voices) {
        if (voice.wave === 'noise') expect(voice.filter).toBeDefined();
      }
    }
  });
});

describe('duration limits (requirement 2.4)', () => {
  it('keeps every cue under 1.5 s, and win, lose and themeSwitch under 2 s', () => {
    for (const { cue, recipe } of ALL) {
      const limit = LONG_CUES.includes(cue) ? MAX_LONG_CUE_SECONDS : MAX_CUE_SECONDS;
      expect(recipe.duration, `${cue}`).toBeLessThanOrEqual(limit);
      expect(recipeEnd(recipe), `${cue}`).toBeLessThanOrEqual(recipe.duration);
    }
  });
});

describe('loudness (requirement 2.5)', () => {
  it('has the loudest cue no more than 6 dB above the quietest, measured from the gains', () => {
    const peaks = ALL.map((x) => recipePeak(x.recipe));
    const ratio = Math.max(...peaks) / Math.min(...peaks);
    expect(20 * Math.log10(ratio)).toBeLessThanOrEqual(6);
  });

  it('declares the peak it really has, and stays well under full scale', () => {
    for (const { cue, recipe } of ALL) {
      expect(recipePeak(recipe), cue).toBeCloseTo(recipe.peak, 2);
      expect(recipe.peak, cue).toBeLessThanOrEqual(0.75);
    }
  });
});

describe('not frightening (requirement 2.6)', () => {
  it('has no low drones: nothing tonal below 80 Hz, and the one low saw is short and filtered', () => {
    for (const { cue, recipe } of ALL) {
      for (const voice of recipe.voices) {
        if (voice.wave === 'sawtooth') {
          expect(cue).toBe('themeSwitch');
          expect(voice.filter?.type).toBe('lowpass');
          expect(voice.gain.points[voice.gain.points.length - 1]?.t ?? 9).toBeLessThanOrEqual(0.4);
        }
      }
    }
  });

  it('opens every voice with a fade-in, so no sound starts at full level', () => {
    for (const { recipe } of ALL) {
      for (const voice of recipe.voices) {
        expect(voice.gain.points[0]?.v ?? 1).toBeLessThan(0.01);
      }
    }
  });
});

describe('flags', () => {
  it('marks only bonkHit, win and lose as important', () => {
    const important = ALL.filter((x) => x.recipe.important).map((x) => x.cue);
    expect(new Set(important)).toEqual(new Set(['bonkHit', 'win', 'lose']));
  });

  it('gives bonkHit a 120 ms gap (at most one per 120 ms)', () => {
    for (const theme of THEME_IDS) expect(getRecipe('bonkHit', theme).minGapMs).toBe(120);
  });
});
