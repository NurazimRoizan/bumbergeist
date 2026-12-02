import { AbsoluteFill } from 'remotion';
import { FONT, SPOOKY as C } from '../theme';
import { GAME_NAME } from '../config';

const BLUE = '#9ED8F5';
const ORANGE = '#FF8A1F';
const CELLS = 26;
const SIZE = 38;
const GAP = 8;

/** A fixed picture of a battle: blue holds the left, orange the right, and the border is mixed. */
const owner = (i: number): string => {
  if (i < 9) return BLUE;
  if (i > 16) return ORANGE;
  return [BLUE, ORANGE, C.tile, BLUE, C.tile, ORANGE, ORANGE, BLUE] [i - 9] ?? C.tile;
};

/** The YouTube thumbnail, 1280x720. */
export const Thumbnail: React.FC = () => (
  <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, overflow: 'hidden' }}>
    <div style={{ position: 'absolute', left: 60, top: 36, fontSize: 170, fontWeight: 700, lineHeight: 1, color: C.peek, textShadow: `0 8px 0 ${C.lock}` }}>1961</div>
    <div style={{ position: 'absolute', right: 60, top: 70, fontSize: 64, fontWeight: 700, color: C.inkSoft }}>{GAME_NAME}</div>

    <div style={{ position: 'absolute', left: 60, top: 240, fontSize: 112, fontWeight: 700, lineHeight: 1 }}>YOUR PROGRAM</div>
    <div style={{ position: 'absolute', left: 52, top: 330, fontSize: 250, fontWeight: 700, lineHeight: 1, color: C.go, textShadow: `0 10px 0 ${C.catProtect}` }}>PLAYS.</div>

    <div style={{ position: 'absolute', left: (1280 - (CELLS * (SIZE + GAP) - GAP)) / 2, top: 620, display: 'flex', gap: GAP }}>
      {Array.from({ length: CELLS }, (_, i) => (
        <div key={i} style={{ width: SIZE, height: SIZE, borderRadius: 9, background: owner(i) }} />
      ))}
    </div>
  </AbsoluteFill>
);
