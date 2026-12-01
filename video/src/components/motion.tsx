import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, interpolate, random, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { SPOOKY as C } from '../theme';

/** Springs in from a bigger or smaller size at frame `at` (a "slam"). Renders nothing before `at`. */
export const Pop: React.FC<{ at: number; fromScale?: number; children: ReactNode; style?: CSSProperties }> = ({ at, fromScale = 2.6, children, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < at) return null;
  const t = spring({ frame: frame - at, fps, config: { damping: 9, stiffness: 230, mass: 0.7 } });
  const opacity = interpolate(frame - at, [0, 4], [0, 1], { extrapolateRight: 'clamp' });
  return <div style={{ transform: `scale(${fromScale + (1 - fromScale) * t})`, opacity, ...style }}>{children}</div>;
};

/** Throws its children up and off the screen between `at - 8` and `at`. */
export const ExitUp: React.FC<{ at: number; children: ReactNode }> = ({ at, children }) => {
  const frame = useCurrentFrame();
  const out = interpolate(frame, [at - 8, at], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  if (frame >= at) return null;
  return <div style={{ transform: `translateY(${-out * out * 1000}px)`, opacity: 1 - out * 0.6 }}>{children}</div>;
};

/**
 * A soft glow behind the content, used to mark an impact. It swells over 6 frames to at most 16% and fades over
 * about 20 frames from the middle of the screen. It is never white and never a full-screen flash: bright flashes
 * are uncomfortable to watch and can be unsafe for light-sensitive viewers.
 */
export const Flash: React.FC<{ at: number; color?: string }> = ({ at, color = '#C9B6FF' }) => {
  const frame = useCurrentFrame();
  const age = frame - at;
  if (age < 0 || age > 22) return null;
  const opacity = interpolate(age, [0, 6, 22], [0, 0.16, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, ${color} 0%, transparent 65%)`, opacity, pointerEvents: 'none' }} />;
};
/** Screen shake: the sum of a decaying kick for every hit frame. */
export const shakeAt = (frame: number, hits: readonly number[], amp = 9): { x: number; y: number } => {
  let strength = 0;
  for (const hit of hits) {
    const age = frame - hit;
    if (age >= 0 && age < 9) strength = Math.max(strength, amp * (1 - age / 9));
  }
  return { x: (random(`shx${frame}`) - 0.5) * 2 * strength, y: (random(`shy${frame}`) - 0.5) * 2 * strength };
};

/**
 * A slanted pink panel that sweeps across the screen. `cover` hides the scene, `reveal` uncovers it.
 * The Match scene opens on the same pink, so scenes join without a cut.
 */
export const Wipe: React.FC<{ from: number; to: number; mode: 'cover' | 'reveal' }> = ({ from, to, mode }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [from, to], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  if (mode === 'reveal' && t >= 1) return null;
  if (mode === 'cover' && t <= 0) return null;
  const left = mode === 'cover' ? -2500 + t * 2350 : -150 + t * 2100;
  return <div style={{ position: 'absolute', top: -100, bottom: -100, left, width: 2500, background: C.lock, transform: 'skewX(-12deg)' }} />;
};

/** Cells that flicker in the game's colors, so even the title cards look like the arena. */
export const CellFlicker: React.FC<{ density: number; opacity?: number }> = ({ density, opacity = 0.3 }) => {
  const frame = useCurrentFrame();
  const size = 48;
  const cols = 40;
  const rows = 23;
  const bucket = Math.floor(frame / 5);
  const lit: React.ReactNode[] = [];
  for (let i = 0; i < cols * rows; i += 1) {
    const r = random(`f${i}-${bucket}`);
    if (r > density) continue;
    const color = r < density / 2 ? '#9ED8F5' : '#FF8A1F';
    lit.push(<rect key={i} x={(i % cols) * size + 4} y={Math.floor(i / cols) * size + 4} width={size - 8} height={size - 8} rx={9} fill={color} />);
  }
  return (
    <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, opacity }}>
      {lit}
    </svg>
  );
};

/** A spring that starts at frame `at` and settles at 1. Zero before then. */
export const usePop = (at: number, damping = 10, stiffness = 200): number => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame < at ? 0 : spring({ frame: frame - at, fps, config: { damping, stiffness } });
};
