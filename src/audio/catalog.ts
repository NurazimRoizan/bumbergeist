/**
 * The sound catalog: one recipe per cue and theme (themed-audio design section 3). Pure data built with a few
 * small helpers; no Web Audio types. Every recipe is scaled so that its loudest moment equals the level chosen
 * for that cue (`levels` below), which keeps the loudest cue within 6 dB of the quietest (requirement 2.5).
 * The values are first guesses to be tuned by ear (task 2.4); this file is the place to change them.
 *
 * Dark (Spooky Toybox): music-box tones in A minor pentatonic, soft knocks and creaks, giggly blips.
 * Light (Bath Time): marimba plucks in C major pentatonic, rubber squeaks, bubble pops, splashes.
 *
 * Because a recipe holds at most 6 voices, the two fanfares (`win`) use five notes and one sparkle.
 */
import { EXP_FLOOR, env, hold, recipeEnd, recipePeak } from './recipes';
import type { Envelope, Recipe, Voice, VoiceFilter, Wave } from './recipes';
import type { ThemeId } from '../ui/theme/themes';

export const CUE_NAMES = [
  'uiTap',
  'stickerAdd',
  'stickerRemove',
  'stickerDrop',
  'undo',
  'playStart',
  'pause',
  'peek',
  'peekMiss',
  'peekEnemy',
  'peekMissEnemy',
  'lock',
  'bonkHit',
  'bonkMiss',
  'clone',
  'shell',
  'sleep',
  'slide',
  'popOut',
  'win',
  'lose',
  'themeSwitch',
  'notAllowed',
] as const;

export type CueName = (typeof CUE_NAMES)[number];

/** Cues allowed to run up to 2 seconds; every other cue stays under 1.5 (requirement 2.4). */
export const LONG_CUES: readonly CueName[] = ['win', 'lose', 'themeSwitch'];
export const MAX_CUE_SECONDS = 1.5;
export const MAX_LONG_CUE_SECONDS = 2;

/** The scaled loudest moment of each cue. Taps are quiet, the big moments a little louder. */
const levels: Readonly<Record<CueName, number>> = {
  uiTap: 0.4,
  stickerAdd: 0.5,
  stickerRemove: 0.5,
  stickerDrop: 0.5,
  undo: 0.45,
  playStart: 0.5,
  pause: 0.45,
  peek: 0.5,
  peekMiss: 0.38, // D30: the most repeated sound, kept soft
  peekEnemy: 0.5,
  peekMissEnemy: 0.38,
  lock: 0.5,
  bonkHit: 0.65,
  bonkMiss: 0.45,
  clone: 0.5,
  shell: 0.45,
  sleep: 0.45,
  slide: 0.4,
  popOut: 0.5,
  win: 0.66, // D34: trimmed from 0.7 so themeSwitch could go lower within the 6 dB spread
  lose: 0.6,
  themeSwitch: 0.34, // D30/D34: was 0.55, then 0.38; owner: still too loud
  notAllowed: 0.4,
};

/** Cues that duck the ambience (requirement 5.2), and the bonk's longer repeat gap (requirement 3.8). */
const IMPORTANT: readonly CueName[] = ['bonkHit', 'win', 'lose'];
const MIN_GAP_MS: Partial<Record<CueName, number>> = { bonkHit: 120 };

/** Pitches in Hz. Dark uses A minor pentatonic, light uses C major pentatonic. */
const A4 = 440;
const C5 = 523.25;
const D5 = 587.33;
const E5 = 659.25;
const G4 = 392;
const G5 = 783.99;
const A5 = 880;
const C6 = 1046.5;
const E6 = 1318.5;
const G6 = 1568;

// ---- Helpers ---------------------------------------------------------------------------------------------

interface ToneOptions {
  /** Glide to this frequency over the length of the note (exponential). */
  readonly to?: number;
  readonly filter?: VoiceFilter;
  readonly detune?: number;
  /** Seconds to fade in; keeps soft sounds from clicking. */
  readonly attack?: number;
}

/** A pitch envelope: flat, or a glide when `to` is given. */
const pitch = (hz: number, len: number, to?: number): Envelope =>
  to === undefined ? hold(hz, len) : env('exp', [0, hz], [len, to]);

/** A quick fade in and an exponential fade out: a pluck, tick or bell. Gains are relative; the recipe is scaled later. */
const decay = (len: number, gain: number, attack: number): Envelope =>
  env('exp', [0, EXP_FLOOR], [attack, gain], [len, EXP_FLOOR]);

const tone = (wave: Exclude<Wave, 'noise'>, hz: number, at: number, len: number, gain: number, o: ToneOptions = {}): Voice => ({
  wave,
  freq: pitch(hz, len, o.to),
  gain: decay(len, gain, o.attack ?? 0.008),
  delay: at,
  ...(o.filter ? { filter: o.filter } : {}),
  ...(o.detune !== undefined ? { detune: o.detune } : {}),
});

/** Filtered noise (a whoosh, knock, splash or puff). The filter sweeps from `from` to `to` Hz. */
const noise = (
  type: VoiceFilter['type'],
  from: number,
  to: number,
  at: number,
  len: number,
  gain: number,
  q = 1,
  attack = 0.02,
): Voice => ({
  wave: 'noise',
  freq: hold(1, len),
  gain: decay(len, gain, Math.min(attack, len / 2)),
  delay: at,
  filter: { type, freq: from === to ? hold(from, len) : env('exp', [0, from], [len, to]), q },
});

const lowpass = (hz: number): VoiceFilter => ({ type: 'lowpass', freq: hold(hz, 1), q: 0.7 });

/**
 * Scales every gain so the recipe's loudest moment equals the cue's level, and fills in duration, peak and flags.
 * Floor points of exponential ramps stay at the floor, so fades still reach silence.
 */
const make = (name: CueName, voices: readonly Voice[]): Recipe => {
  const raw: Recipe = { voices, duration: 1, peak: 1 };
  const scale = levels[name] / recipePeak(raw);
  const scaled = voices.map(
    (voice): Voice => ({
      ...voice,
      gain: {
        ...voice.gain,
        points: voice.gain.points.map((p) => (p.v > EXP_FLOOR ? { t: p.t, v: p.v * scale } : p)),
      },
    }),
  );
  const end = recipeEnd({ voices: scaled, duration: 0, peak: 0 });
  const gap = MIN_GAP_MS[name];
  return {
    voices: scaled,
    duration: Math.round((end + 0.02) * 1000) / 1000,
    peak: levels[name],
    ...(IMPORTANT.includes(name) ? { important: true } : {}),
    ...(gap !== undefined ? { minGapMs: gap } : {}),
  };
};

type ThemeRecipes = Readonly<Record<ThemeId, Recipe>>;
const both = (name: CueName, dark: readonly Voice[], light: readonly Voice[]): ThemeRecipes => ({
  'spooky-dark': make(name, dark),
  'bath-light': make(name, light),
});

// ---- The catalog -----------------------------------------------------------------------------------------

export const CATALOG: Readonly<Record<CueName, ThemeRecipes>> = {
  uiTap: both('uiTap', [tone('sine', E6, 0, 0.08, 1)], [tone('triangle', A5, 0, 0.07, 1)]),

  stickerAdd: both(
    'stickerAdd',
    [tone('sine', E5, 0, 0.22, 1), tone('sine', A5, 0.09, 0.26, 1)],
    [tone('triangle', C5, 0, 0.2, 1), tone('triangle', G5, 0.09, 0.24, 1)],
  ),

  stickerRemove: both(
    'stickerRemove',
    [tone('sine', A5, 0, 0.2, 1, { to: E5 }), noise('lowpass', 1200, 400, 0, 0.2, 0.4)],
    [tone('triangle', G5, 0, 0.18, 1, { to: C5 }), tone('sine', 400, 0.14, 0.05, 0.8, { to: 1200 })],
  ),

  stickerDrop: both(
    'stickerDrop',
    [noise('lowpass', 600, 200, 0, 0.07, 1, 1, 0.004), tone('sine', 220, 0, 0.12, 0.6, { to: 150, attack: 0.004 })],
    [noise('bandpass', 1500, 800, 0, 0.15, 1, 0.8, 0.01), tone('sine', 500, 0, 0.06, 0.35, { to: 300 })],
  ),

  undo: both(
    'undo',
    [tone('sine', 500, 0, 0.2, 1, { to: 900, attack: 0.03 }), tone('sine', 1000, 0.05, 0.15, 0.3, { to: 1800, attack: 0.03 })],
    [tone('square', 500, 0, 0.14, 1, { to: 1000, filter: lowpass(2500) })],
  ),

  playStart: both(
    'playStart',
    [tone('sine', A4, 0, 0.2, 1), tone('sine', C5, 0.08, 0.2, 1), tone('sine', E5, 0.16, 0.3, 1)],
    [tone('triangle', C5, 0, 0.2, 1), tone('triangle', E5, 0.08, 0.2, 1), tone('triangle', G5, 0.16, 0.3, 1)],
  ),

  pause: both('pause', [tone('sine', 330, 0, 0.32, 1)], [tone('triangle', G4, 0, 0.28, 1)]),

  peek: both(
    'peek',
    [noise('bandpass', 400, 1200, 0, 0.22, 0.6, 1, 0.05), tone('sine', 1568, 0.15, 0.07, 0.8)],
    [
      tone('sine', 600, 0, 0.22, 1, { to: 900, attack: 0.02 }),
      tone('sine', 700, 0.2, 0.05, 0.5, { to: 1400 }),
      tone('sine', 800, 0.26, 0.05, 0.4, { to: 1500 }),
    ],
  ),

  peekMiss: both(
    'peekMiss',
    // D30: heard about every other tick, so it is a soft low "hmm" with a slow fade-in and a breathy tail, not a pitched blip.
    [
      // D34: lowered again (owner: still too high): E3 falling to D3, a sub-octave at the 80 Hz floor, darker breath.
      tone('sine', 165, 0, 0.42, 1, { to: 147, attack: 0.07 }),
      tone('sine', 82.5, 0, 0.42, 0.35, { attack: 0.09 }),
      noise('lowpass', 350, 180, 0, 0.36, 0.25, 0.7, 0.09),
    ],
    [
      tone('sine', 262, 0, 0.42, 1, { to: 220, attack: 0.07 }),
      tone('sine', 131, 0, 0.42, 0.35, { attack: 0.09 }),
      noise('lowpass', 700, 300, 0, 0.36, 0.25, 0.7, 0.09),
    ],
  ),

  // The enemy's Peek: the same idea one octave lower, and softer-edged (triangle), so it is told apart by ear (B4).
  peekEnemy: both(
    'peekEnemy',
    [noise('bandpass', 200, 600, 0, 0.22, 0.6, 1, 0.05), tone('triangle', 784, 0.15, 0.09, 0.8)],
    [
      tone('triangle', 300, 0, 0.22, 1, { to: 450, attack: 0.02 }),
      tone('triangle', 350, 0.2, 0.05, 0.5, { to: 700 }),
      tone('triangle', 400, 0.26, 0.05, 0.4, { to: 750 }),
    ],
  ),

  peekMissEnemy: both(
    'peekMissEnemy',
    [
      tone('triangle', 131, 0, 0.42, 1, { to: 117, attack: 0.07 }),
      tone('sine', 82.5, 0, 0.42, 0.35, { attack: 0.09 }),
      noise('lowpass', 260, 140, 0, 0.36, 0.25, 0.7, 0.09),
    ],
    [
      tone('triangle', 196, 0, 0.42, 1, { to: 165, attack: 0.07 }),
      tone('sine', 98, 0, 0.42, 0.35, { attack: 0.09 }),
      noise('lowpass', 500, 220, 0, 0.36, 0.25, 0.7, 0.09),
    ],
  ),

  lock: both(
    'lock',
    [tone('sine', D5, 0, 0.16, 1), tone('sine', A5, 0.12, 0.28, 1), tone('triangle', A5, 0.12, 0.2, 0.3)],
    [tone('sine', 500, 0, 0.06, 1, { to: 1500 }), tone('triangle', E6, 0.05, 0.18, 0.8)],
  ),

  bonkHit: both(
    'bonkHit',
    [
      tone('sine', 200, 0, 0.18, 1, { to: 100, attack: 0.004 }),
      noise('lowpass', 900, 300, 0, 0.07, 0.8, 1, 0.004),
      tone('sine', 700, 0.1, 0.08, 0.4, { to: 1100 }),
      tone('sine', 900, 0.19, 0.08, 0.4, { to: 1300 }),
    ],
    [
      tone('square', 700, 0, 0.12, 0.6, { to: 300, filter: lowpass(2200), attack: 0.004 }),
      tone('sine', 300, 0, 0.08, 1, { to: 120, attack: 0.004 }),
      noise('bandpass', 1000, 1000, 0, 0.05, 0.5, 1, 0.004),
    ],
  ),

  bonkMiss: both(
    'bonkMiss',
    [noise('bandpass', 1500, 500, 0, 0.26, 1, 0.8, 0.06)],
    [noise('bandpass', 900, 1800, 0, 0.26, 1, 1.5, 0.06)],
  ),

  clone: both(
    'clone',
    [tone('sine', A5, 0, 0.2, 1), tone('sine', C6, 0.07, 0.2, 1), tone('sine', E6, 0.14, 0.28, 1)],
    [
      tone('sine', 500, 0, 0.06, 1, { to: 1300 }),
      tone('sine', 700, 0.1, 0.06, 1, { to: 1700 }),
      tone('triangle', G6, 0.12, 0.14, 0.3),
    ],
  ),

  shell: both(
    'shell',
    [noise('highpass', 1200, 1200, 0, 0.16, 0.5, 0.7, 0.04), tone('triangle', 220, 0, 0.3, 1, { attack: 0.03 })],
    [
      tone('sine', 1760, 0, 0.16, 1),
      tone('sine', 2349, 0.09, 0.2, 1),
      noise('bandpass', 3000, 3000, 0, 0.04, 0.4, 4, 0.004),
    ],
  ),

  sleep: both(
    'sleep',
    [tone('sine', E5, 0, 0.36, 1), tone('sine', C5, 0.25, 0.5, 1)],
    [tone('triangle', 700, 0, 0.7, 1, { to: 300, filter: lowpass(1500), attack: 0.04 })],
  ),

  slide: both(
    'slide',
    [noise('bandpass', 1800, 1800, 0, 0.03, 1, 2, 0.004), noise('bandpass', 1800, 1800, 0.07, 0.03, 0.8, 2, 0.004)],
    [
      tone('square', 600, 0, 0.06, 1, { to: 900, filter: lowpass(2400) }),
      tone('square', 700, 0.08, 0.06, 1, { to: 1000, filter: lowpass(2400) }),
    ],
  ),

  popOut: both(
    'popOut',
    [noise('lowpass', 1400, 300, 0, 0.3, 1, 1, 0.03), tone('sine', 400, 0, 0.25, 0.4, { to: 200 })],
    [
      tone('sine', 500, 0, 0.05, 1, { to: 1400 }),
      tone('sine', 600, 0.09, 0.05, 1, { to: 1500 }),
      tone('sine', 450, 0.18, 0.05, 1, { to: 1300 }),
    ],
  ),

  win: both(
    'win',
    [
      tone('sine', A4, 0, 0.5, 1),
      tone('sine', C5, 0.12, 0.5, 1),
      tone('sine', E5, 0.24, 0.5, 1),
      tone('sine', A5, 0.36, 0.55, 1),
      tone('sine', C6, 0.5, 0.9, 1),
      tone('sine', 2093, 0.5, 0.7, 0.25, { detune: 8 }),
    ],
    [
      tone('triangle', C5, 0, 0.5, 1),
      tone('triangle', E5, 0.1, 0.5, 1),
      tone('triangle', G5, 0.2, 0.5, 1),
      tone('triangle', C6, 0.3, 0.55, 1),
      tone('triangle', E6, 0.42, 0.9, 1),
      noise('bandpass', 2500, 1200, 0.42, 0.5, 0.35, 0.8, 0.03),
    ],
  ),

  lose: both(
    'lose',
    [tone('sine', E5, 0, 0.32, 1), tone('sine', D5, 0.2, 0.32, 1), tone('sine', A4, 0.4, 0.7, 1)],
    [
      tone('sine', 600, 0, 0.55, 1, { to: 200, attack: 0.03 }),
      tone('sine', 600, 0.5, 0.05, 0.4, { to: 1500 }),
      tone('sine', 700, 0.62, 0.05, 0.35, { to: 1600 }),
      tone('sine', 650, 0.72, 0.05, 0.3, { to: 1500 }),
    ],
  ),

  themeSwitch: both(
    'themeSwitch',
    [
      tone('sawtooth', 120, 0, 0.35, 0.6, { to: 200, filter: lowpass(600), attack: 0.06 }),
      tone('sine', A5, 0.3, 0.45, 1),
      tone('sine', E6, 0.38, 0.45, 0.8),
      tone('sine', 1760, 0.46, 0.5, 0.6),
    ],
    [
      noise('bandpass', 1200, 2500, 0, 0.4, 1, 0.8, 0.04),
      tone('triangle', C6, 0.25, 0.5, 0.8),
      tone('triangle', E6, 0.33, 0.5, 0.8),
      tone('triangle', G6, 0.41, 0.6, 0.8),
    ],
  ),

  notAllowed: both(
    'notAllowed',
    [
      noise('lowpass', 500, 500, 0, 0.06, 1, 1, 0.004),
      tone('sine', 180, 0, 0.08, 0.6, { attack: 0.004 }),
      noise('lowpass', 500, 500, 0.12, 0.06, 1, 1, 0.004),
      tone('sine', 180, 0.12, 0.08, 0.6, { attack: 0.004 }),
    ],
    [
      tone('square', 500, 0, 0.07, 1, { to: 400, filter: lowpass(1800) }),
      tone('square', 500, 0.12, 0.07, 1, { to: 400, filter: lowpass(1800) }),
    ],
  ),
};

export const getRecipe = (cue: CueName, theme: ThemeId): Recipe => CATALOG[cue][theme];
