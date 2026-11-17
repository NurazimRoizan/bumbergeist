/**
 * Sound recipes: pure data that describes one synthesized sound (themed-audio design section 2).
 * Nothing here touches the Web Audio API, React or the stores, so every rule can be tested in Vitest's
 * node environment. The engine turns a `Recipe` into nodes; the catalog lists one per cue and theme.
 */

export type Wave = 'sine' | 'triangle' | 'square' | 'sawtooth' | 'noise';

export interface EnvelopePoint {
  /** Seconds from the start of the voice. */
  readonly t: number;
  readonly v: number;
}

/** A value over time: a first point, then ramps between the points. */
export interface Envelope {
  readonly points: readonly EnvelopePoint[];
  /** `exp` ramps need values above zero; the engine floors them at `EXP_FLOOR`. */
  readonly curve: 'linear' | 'exp';
}

export type FilterType = 'lowpass' | 'bandpass' | 'highpass';

export interface VoiceFilter {
  readonly type: FilterType;
  /** Cutoff or center in Hz over time. */
  readonly freq: Envelope;
  readonly q: number;
}

export interface Voice {
  readonly wave: Wave;
  /** Hz over time. Ignored for noise. */
  readonly freq: Envelope;
  /** 0..1 over time. */
  readonly gain: Envelope;
  readonly filter?: VoiceFilter;
  /** Start offset inside the cue, in seconds. */
  readonly delay: number;
  /** Cents. */
  readonly detune?: number;
}

export interface Recipe {
  /** 1 to `MAX_VOICES`. */
  readonly voices: readonly Voice[];
  /** Seconds; must cover the end of the last voice. */
  readonly duration: number;
  /** Declared peak 0..1, used by the loudness check across cues. */
  readonly peak: number;
  /** Ducks the ambience while it plays. */
  readonly important?: boolean;
  /** Rate-limit override in ms (default `DEFAULT_GAP_MS`). */
  readonly minGapMs?: number;
}

/** The floor an exponential ramp never goes below (Web Audio cannot ramp to or from 0). */
export const EXP_FLOOR = 0.0001;
export const MAX_VOICES = 6;
export const DEFAULT_GAP_MS = 40;

/** Authoring bounds (design section 3). The catalog test applies them to every recipe. */
export const TONAL_FREQ_MIN = 80;
export const TONAL_FREQ_MAX = 6000;
export const VOICE_GAIN_MAX = 0.8;
export const TOTAL_GAIN_MAX = 1.2;
/** Allowed distance between the declared peak and the measured one. */
export const PEAK_TOLERANCE = 0.05;

/** Shorthand for authors: an envelope from `[t, v]` pairs. */
export const env = (curve: Envelope['curve'], ...pairs: readonly (readonly [number, number])[]): Envelope => ({
  curve,
  points: pairs.map(([t, v]) => ({ t, v })),
});

/** A constant envelope that holds `v` until `t`. */
export const hold = (v: number, t: number): Envelope => ({ curve: 'linear', points: [{ t: 0, v }, { t, v }] });

const lastTime = (envelope: Envelope): number => envelope.points[envelope.points.length - 1]?.t ?? 0;

/** When a voice ends, in seconds from the start of the cue: its delay plus the end of its gain envelope. */
export const voiceEnd = (voice: Voice): number => voice.delay + lastTime(voice.gain);

/** When the last voice of a recipe ends, in seconds from the start of the cue. */
export const recipeEnd = (recipe: Recipe): number => recipe.voices.reduce((end, voice) => Math.max(end, voiceEnd(voice)), 0);

/** The value of an envelope at time `t`, interpolated linearly (an upper bound for `exp`). 0 outside the voice. */
const gainAt = (voice: Voice, cueTime: number): number => {
  const t = cueTime - voice.delay;
  const points = voice.gain.points;
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || t < first.t || t > last.t) return 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b || t > b.t) continue;
    const span = b.t - a.t;
    return span <= 0 ? b.v : a.v + ((b.v - a.v) * (t - a.t)) / span;
  }
  return last.v;
};

/**
 * The loudest moment of a recipe: the largest sum of all voice gains at any one time. Summing is the safe
 * reading, because voices that overlap add up in the sfx bus. Only breakpoints need checking, since the sum
 * of straight lines peaks at a breakpoint. Exponential ramps lie below the straight line, so this never
 * under-reports.
 */
export const recipePeak = (recipe: Recipe): number => {
  const times = new Set<number>();
  for (const voice of recipe.voices) {
    for (const point of voice.gain.points) times.add(voice.delay + point.t);
  }
  let peak = 0;
  for (const time of times) {
    let sum = 0;
    for (const voice of recipe.voices) sum += gainAt(voice, time);
    peak = Math.max(peak, sum);
  }
  return peak;
};

export interface PitchRange {
  readonly min: number;
  readonly max: number;
}

/** The lowest and highest frequency of the tonal (non-noise) voices, or null when there are none. */
export const pitchRange = (recipe: Recipe): PitchRange | null => {
  let min = Infinity;
  let max = -Infinity;
  for (const voice of recipe.voices) {
    if (voice.wave === 'noise') continue;
    for (const point of voice.freq.points) {
      min = Math.min(min, point.v);
      max = Math.max(max, point.v);
    }
  }
  return min === Infinity ? null : { min, max };
};

const envelopeProblems = (name: string, envelope: Envelope, problems: string[]): void => {
  const { points } = envelope;
  if (points.length < 2) problems.push(`${name}: needs at least 2 points`);
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i];
    if (!point) continue;
    if (!Number.isFinite(point.t) || !Number.isFinite(point.v)) problems.push(`${name}: point ${i} is not finite`);
    if (point.t < 0) problems.push(`${name}: point ${i} has negative time`);
    if (i > 0 && point.t < (points[i - 1]?.t ?? 0)) problems.push(`${name}: times go backwards at point ${i}`);
    if (envelope.curve === 'exp' && point.v <= 0) problems.push(`${name}: exp curve needs values above 0 (point ${i})`);
  }
};

/**
 * Everything wrong with a recipe's structure, as readable messages (empty when it is fine). The catalog test
 * runs this on every recipe and adds the per-cue duration limit.
 */
export const recipeProblems = (recipe: Recipe): string[] => {
  const problems: string[] = [];
  const count = recipe.voices.length;
  if (count < 1 || count > MAX_VOICES) problems.push(`needs 1 to ${MAX_VOICES} voices, has ${count}`);
  if (!(recipe.duration > 0)) problems.push('duration must be above 0');
  if (!(recipe.peak > 0 && recipe.peak <= 1)) problems.push('declared peak must be in (0, 1]');

  recipe.voices.forEach((voice, index) => {
    const name = `voice ${index}`;
    envelopeProblems(`${name} gain`, voice.gain, problems);
    if (voice.wave !== 'noise') envelopeProblems(`${name} freq`, voice.freq, problems);
    if (voice.delay < 0) problems.push(`${name}: negative delay`);
    for (const point of voice.gain.points) {
      if (point.v < 0 || point.v > VOICE_GAIN_MAX) problems.push(`${name}: gain ${point.v} outside 0..${VOICE_GAIN_MAX}`);
    }
    if (voice.wave === 'noise') {
      if (!voice.filter) problems.push(`${name}: noise must be filtered`);
    } else {
      for (const point of voice.freq.points) {
        if (point.v < TONAL_FREQ_MIN || point.v > TONAL_FREQ_MAX) {
          problems.push(`${name}: ${point.v} Hz outside ${TONAL_FREQ_MIN}..${TONAL_FREQ_MAX}`);
        }
      }
    }
    if (voice.filter) {
      envelopeProblems(`${name} filter`, voice.filter.freq, problems);
      if (!(voice.filter.q > 0)) problems.push(`${name}: filter q must be above 0`);
    }
  });

  const end = recipeEnd(recipe);
  if (end > recipe.duration + 1e-9) problems.push(`duration ${recipe.duration}s ends before the last voice (${end}s)`);

  const measured = recipePeak(recipe);
  if (measured > TOTAL_GAIN_MAX) problems.push(`summed gain ${measured.toFixed(2)} above ${TOTAL_GAIN_MAX}`);
  if (Math.abs(measured - recipe.peak) > PEAK_TOLERANCE) {
    problems.push(`declared peak ${recipe.peak} differs from measured ${measured.toFixed(2)}`);
  }
  return problems;
};
