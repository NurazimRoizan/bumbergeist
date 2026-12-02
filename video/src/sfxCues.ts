import type { CueName } from '../../src/audio/catalog';
import raw from './data/match.json';
import { SCENES } from './timeline';

/** One sound effect on the video's timeline. `at` is in frames from the start of the whole video. */
export interface SfxCue {
  at: number;
  cue: CueName;
  /** 0 to 1, on top of the cue's own level. */
  volume: number;
  /** 1 is the normal pitch; 1.12 is two semitones up. */
  rate?: number;
}

/** The scenes in play order. Keep it the same as the order in Demo.tsx. */
const ORDER = ['intro', 'hook', 'idea', 'match', 'famous', 'modern', 'bonus', 'kiro', 'end'] as const;
type SceneName = (typeof ORDER)[number];

const startOf = (scene: SceneName): number => {
  let at = 0;
  for (const name of ORDER) {
    if (name === scene) break;
    at += SCENES[name];
  }
  return at;
};

/** Cues given in frames from the start of their scene, moved onto the whole timeline. */
const inScene = (scene: SceneName, cues: readonly SfxCue[]): SfxCue[] => cues.map((c) => ({ ...c, at: c.at + startOf(scene) }));

const q = (at: number, cue: CueName, volume: number, rate = 1): SfxCue => ({ at, cue, volume, rate });

/** A short rising run: the same cue on each frame, a little higher every time. */
const climb = (frames: readonly number[], cue: CueName, volume: number, from = 1, step = 0.08): SfxCue[] =>
  frames.map((at, k) => q(at, cue, volume, from + step * k));

/* ---- The match scene: kills and the lead change come from the real match data ---- */

interface MatchData {
  total: number;
  events: { t: number; k: string }[];
  keys: { cellsBySpecies: [number, number] }[];
}
const match = raw as unknown as MatchData;
const PLAY_START = 30;
const PLAY_FRAMES = 360;

const killFrames = (): number[] => {
  const all = match.events.filter((e) => e.k === 'kill').map((e) => Math.round(PLAY_START + (e.t / match.total) * PLAY_FRAMES));
  const picked: number[] = [];
  const step = Math.max(1, Math.floor(all.length / 12));
  for (let i = 0; i < all.length; i += step) {
    const at = all[i];
    if (at !== undefined && (picked.length === 0 || at - (picked[picked.length - 1] ?? 0) >= 14)) picked.push(at);
  }
  return picked;
};

const crossFrame = (): number | null => {
  const index = match.keys.findIndex((k, i) => i > 0 && k.cellsBySpecies[0] > k.cellsBySpecies[1] && (match.keys[i - 1]?.cellsBySpecies[0] ?? 0) <= (match.keys[i - 1]?.cellsBySpecies[1] ?? 0));
  return index < 0 ? null : Math.round(PLAY_START + (index / (match.keys.length - 1)) * PLAY_FRAMES);
};

const cross = crossFrame();

/** Each wipe that closes a scene gets a soft whoosh. */
const wipes: SfxCue[] = ORDER.filter((s) => s !== 'end').map((s) => q(startOf(s) + SCENES[s] - 14, 'slide', 0.5));

export const SFX_CUES: readonly SfxCue[] = [
  ...wipes,

  ...inScene('intro', [q(34, 'win', 0.5), ...climb([110, 128, 146], 'stickerAdd', 0.4, 1, 0.12), q(214, 'bonkHit', 0.55), q(236, 'clone', 0.5)]),

  ...inScene('hook', [
    q(6, 'popOut', 0.6),
    q(54, 'popOut', 0.6, 1.1),
    q(80, 'lock', 0.5),
    q(94, 'popOut', 0.6, 1.2),
    q(118, 'bonkHit', 0.8),
    q(118, 'win', 0.45),
  ]),

  ...inScene('idea', [
    q(14, 'uiTap', 0.3),
    q(130, 'uiTap', 0.3),
    q(140, 'stickerAdd', 0.35),
    q(175, 'stickerAdd', 0.35, 1.2),
    q(272, 'peek', 0.5),
    q(305, 'peekEnemy', 0.5),
    q(336, 'bonkHit', 0.8),
    q(339, 'bonkHit', 0.5, 0.9),
    q(405, 'clone', 0.55),
    q(480, 'shell', 0.5),
    q(504, 'slide', 0.4),
    q(530, 'lock', 0.6),
    q(548, 'win', 0.5),
  ]),

  ...inScene('match', [
    q(0, 'playStart', 0.6),
    ...[96, 190, 292].map((at) => q(at, 'uiTap', 0.3)),
    ...climb(killFrames(), 'bonkMiss', 0.3, 0.9, 0.015),
    ...(cross === null ? [] : [q(cross, 'clone', 0.6)]),
    q(382, 'win', 0.6),
  ]),

  // Famous: the killer starts at 14, the hunter at 240, the two-sex flop at 510, the cycle at 710.
  ...inScene('famous', [
    ...climb([58, 80, 102, 124, 146], 'bonkHit', 0.5, 1, 0.05),
    q(164, 'stickerAdd', 0.4),
    q(298, 'notAllowed', 0.4),
    q(358, 'notAllowed', 0.4, 1.1),
    q(418, 'lock', 0.6),
    q(426, 'bonkHit', 0.7),
    q(440, 'stickerAdd', 0.4),
    q(610, 'bonkHit', 0.7),
    q(638, 'stickerAdd', 0.4),
    q(714, 'themeSwitch', 0.3),
  ]),

  // Modern: blocks at 14, missions at 214.
  ...inScene('modern', [
    q(34, 'peek', 0.45),
    q(59, 'stickerAdd', 0.4),
    q(72, 'clone', 0.45),
    q(92, 'stickerAdd', 0.4, 1.15),
    q(105, 'bonkHit', 0.5),
    q(214, 'popOut', 0.5),
    ...climb([232, 237, 242, 247, 252, 257, 262, 267], 'stickerAdd', 0.3, 0.9, 0.07),
    q(303, 'win', 0.45),
  ]),

  // Bonus: the title card, then the four clips at 40, 196, 442 and 706. The win screen in the third clip shows at about 590.
  ...inScene('bonus', [q(4, 'popOut', 0.6), q(40, 'uiTap', 0.4), q(196, 'uiTap', 0.4), q(442, 'uiTap', 0.4), q(590, 'win', 0.55), q(706, 'uiTap', 0.4)]),

  // Kiro: specs at 14, steering at 230, hooks at 430, tests at 630, the closer at 780.
  ...inScene('kiro', [
    q(14, 'uiTap', 0.3),
    q(78, 'playStart', 0.45),
    ...climb([248, 264, 280, 296], 'stickerAdd', 0.4, 1, 0.1),
    q(448, 'lock', 0.5),
    q(466, 'lock', 0.5, 1.2),
    q(630, 'uiTap', 0.3),
    ...climb([640, 658, 676, 694, 712], 'stickerAdd', 0.25, 1, 0.08),
    q(730, 'win', 0.5),
    q(780, 'bonkHit', 0.75, 1.1),
    q(806, 'bonkHit', 0.8),
    q(832, 'bonkHit', 0.9, 0.9),
    q(832, 'win', 0.5),
  ]),

  ...inScene('end', [q(10, 'win', 0.6), q(30, 'stickerAdd', 0.35), q(46, 'stickerAdd', 0.35, 1.1), q(62, 'lock', 0.6), q(78, 'stickerAdd', 0.3, 1.2)]),
];
