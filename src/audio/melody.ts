/**
 * The ambient loops as pure data (themed-audio requirement 5.1, 5.6). One step is one beat. Every note is in
 * the theme's pentatonic scale, so nothing can clash; at most two notes sound at once (tune + a soft bass).
 *
 *  - Spooky Toybox: a slow music-box lullaby in A minor pentatonic, 3/4, 8 bars, plus a faint night-air hiss.
 *  - Bath Time: a gentle marimba tune in C major pentatonic, 4/4, 8 bars, plus soft bubbling.
 *
 * Gains are tiny on purpose: the whole bed stays at least 12 dB under the quietest sound effect
 * (`AMBIENCE_PEAK` is checked against the catalog in melody.test.ts).
 */
import type { ThemeId } from '../ui/theme/themes';

export interface MelodyNote {
  /** Beat index inside the loop. */
  readonly step: number;
  /** MIDI note number (69 = A4 = 440 Hz). */
  readonly midi: number;
  /** Length in beats. */
  readonly len: number;
  readonly gain: number;
}

export interface Melody {
  readonly bpm: number;
  readonly beatsPerBar: number;
  readonly bars: number;
  /** Pitch classes allowed (0 = C ... 11 = B). */
  readonly scale: readonly number[];
  /** Tone colour of the notes. */
  readonly wave: 'sine' | 'triangle';
  /** How the bed of noise under the tune is filtered. */
  readonly bed: { readonly type: 'lowpass' | 'bandpass'; readonly freq: number; readonly q: number; readonly gain: number };
  /** Light only: chance per beat of one tiny bubble blip. */
  readonly bubbleChance: number;
  readonly notes: readonly MelodyNote[];
}

export const TUNE_GAIN = 0.037;
export const BASS_GAIN = 0.02;
export const BED_GAIN = 0.01;
export const BUBBLE_GAIN = 0.012;
/** The loudest the whole bed can be: tune + bass + bed + a bubble all at once. */
export const AMBIENCE_PEAK = TUNE_GAIN + BASS_GAIN + BED_GAIN + BUBBLE_GAIN;

const A_MINOR_PENTATONIC = [9, 0, 2, 4, 7]; // A C D E G
const C_MAJOR_PENTATONIC = [0, 2, 4, 7, 9]; // C D E G A

const tune = (pairs: readonly (readonly [number, number, number])[]): MelodyNote[] =>
  pairs.map(([step, midi, len]) => ({ step, midi, len, gain: TUNE_GAIN }));
const bass = (pairs: readonly (readonly [number, number, number])[]): MelodyNote[] =>
  pairs.map(([step, midi, len]) => ({ step, midi, len, gain: BASS_GAIN }));

const SPOOKY: Melody = {
  bpm: 66,
  beatsPerBar: 3,
  bars: 8,
  scale: A_MINOR_PENTATONIC,
  wave: 'sine',
  bed: { type: 'lowpass', freq: 500, q: 0.7, gain: BED_GAIN },
  bubbleChance: 0,
  notes: [
    ...tune([
      [0, 76, 2], [2, 74, 1],
      [3, 72, 2], [5, 69, 1],
      [6, 72, 1], [7, 74, 1], [8, 76, 1],
      [9, 69, 3],
      [12, 76, 2], [14, 79, 1],
      [15, 76, 2], [17, 74, 1],
      [18, 72, 1], [19, 74, 1], [20, 72, 1],
      [21, 69, 3],
    ]),
    ...bass([
      [0, 57, 3], [3, 52, 3], [6, 60, 3], [9, 57, 3],
      [12, 60, 3], [15, 55, 3], [18, 52, 3], [21, 57, 3],
    ]),
  ],
};

const BATH: Melody = {
  bpm: 96,
  beatsPerBar: 4,
  bars: 8,
  scale: C_MAJOR_PENTATONIC,
  wave: 'triangle',
  bed: { type: 'bandpass', freq: 900, q: 0.8, gain: BED_GAIN },
  bubbleChance: 0.2,
  notes: [
    ...tune([
      [0, 72, 1], [1, 76, 1], [2, 79, 2],
      [4, 81, 1], [5, 79, 1], [6, 76, 2],
      [8, 74, 1], [9, 76, 1], [10, 79, 1], [11, 76, 1],
      [12, 74, 2], [14, 72, 2],
      [16, 76, 1], [17, 79, 1], [18, 81, 2],
      [20, 79, 1], [21, 76, 1], [22, 74, 2],
      [24, 72, 1], [25, 74, 1], [26, 76, 1], [27, 79, 1],
      [28, 72, 4],
    ]),
    ...bass([
      [0, 48, 2], [4, 57, 2], [8, 55, 2], [12, 55, 2],
      [16, 48, 2], [20, 57, 2], [24, 50, 2], [28, 48, 2],
    ]),
  ],
};

export const MELODIES: Readonly<Record<ThemeId, Melody>> = { 'spooky-dark': SPOOKY, 'bath-light': BATH };

export const loopSteps = (melody: Melody): number => melody.bars * melody.beatsPerBar;
export const secondsPerStep = (melody: Melody): number => 60 / melody.bpm;
export const midiToHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** The most notes sounding at the same time anywhere in the loop (a note wraps past the loop end). */
export const maxPolyphony = (melody: Melody): number => {
  const steps = loopSteps(melody);
  let max = 0;
  for (let s = 0; s < steps; s += 1) {
    const sounding = melody.notes.filter((n) => {
      const end = n.step + n.len;
      return (s >= n.step && s < end) || (end > steps && s < end - steps);
    }).length;
    max = Math.max(max, sounding);
  }
  return max;
};

/** The notes that start on a step. */
export const notesAt = (melody: Melody, step: number): readonly MelodyNote[] => melody.notes.filter((n) => n.step === step);
