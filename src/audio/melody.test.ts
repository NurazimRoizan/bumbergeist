import { describe, expect, it } from 'vitest';
import { THEME_IDS } from '../ui/theme/themes';
import { CATALOG, CUE_NAMES } from './catalog';
import { AMBIENCE_PEAK, MELODIES, TUNE_GAIN, loopSteps, maxPolyphony, midiToHz, notesAt } from './melody';
import { TONAL_FREQ_MAX, TONAL_FREQ_MIN, recipePeak } from './recipes';

const ALL = THEME_IDS.map((id) => [id, MELODIES[id]] as const);

describe('ambient melodies (requirement 5.6)', () => {
  it.each(ALL)('%s: every note is in the declared pentatonic scale', (_id, melody) => {
    expect(melody.scale).toHaveLength(5);
    for (const note of melody.notes) expect(melody.scale).toContain(((note.midi % 12) + 12) % 12);
  });

  it.each(ALL)('%s: never more than 3 notes at once', (_id, melody) => {
    expect(maxPolyphony(melody)).toBeLessThanOrEqual(3);
  });

  it.each(ALL)('%s: 8 to 16 bars, and every note fits in the loop (bars x beats per bar)', (_id, melody) => {
    expect(melody.bars).toBeGreaterThanOrEqual(8);
    expect(melody.bars).toBeLessThanOrEqual(16);
    const steps = loopSteps(melody);
    expect(steps).toBe(melody.bars * melody.beatsPerBar);
    for (const note of melody.notes) {
      expect(note.step).toBeGreaterThanOrEqual(0);
      expect(note.step + note.len).toBeLessThanOrEqual(steps);
      expect(note.len).toBeGreaterThan(0);
    }
  });

  it.each(ALL)('%s: loops smoothly (no jump of more than an octave from the last tune note to the first)', (_id, melody) => {
    const tune = melody.notes.filter((n) => n.gain === TUNE_GAIN).sort((a, b) => a.step - b.step);
    const first = tune[0];
    const last = tune[tune.length - 1];
    if (!first || !last) throw new Error('no tune');
    expect(Math.abs(first.midi - last.midi)).toBeLessThanOrEqual(12);
    // Also inside the tune.
    for (let i = 1; i < tune.length; i += 1) {
      expect(Math.abs((tune[i]?.midi ?? 0) - (tune[i - 1]?.midi ?? 0))).toBeLessThanOrEqual(12);
    }
  });

  it.each(ALL)('%s: has a note on the first beat and stays inside the tonal range', (_id, melody) => {
    expect(notesAt(melody, 0).length).toBeGreaterThan(0);
    for (const note of melody.notes) {
      expect(midiToHz(note.midi)).toBeGreaterThanOrEqual(TONAL_FREQ_MIN);
      expect(midiToHz(note.midi)).toBeLessThanOrEqual(TONAL_FREQ_MAX);
    }
  });

  it('keeps tempos slow and gentle', () => {
    for (const [, melody] of ALL) {
      expect(melody.bpm).toBeGreaterThanOrEqual(50);
      expect(melody.bpm).toBeLessThanOrEqual(110);
    }
  });
});

describe('ambience level (requirement 5.2)', () => {
  it('stays at least 12 dB under the quietest sound effect, even when every layer peaks together', () => {
    const quietest = Math.min(...CUE_NAMES.flatMap((cue) => THEME_IDS.map((t) => recipePeak(CATALOG[cue][t]))));
    expect(20 * Math.log10(quietest / AMBIENCE_PEAK)).toBeGreaterThanOrEqual(12);
  });

  it('declares no note louder than the tune gain', () => {
    for (const [, melody] of ALL) {
      for (const note of melody.notes) expect(note.gain).toBeLessThanOrEqual(0.06);
    }
  });

  it('A4 is 440 Hz', () => {
    expect(midiToHz(69)).toBe(440);
  });
});
