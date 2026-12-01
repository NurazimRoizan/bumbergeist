import { AbsoluteFill, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import code from '../data/replicator.json';
import { CellFlicker, Wipe } from '../components/motion';
import { FONT, MONO, SPOOKY } from '../theme';

type Palette = typeof SPOOKY;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const usePop = (at: number, damping = 10, stiffness = 200): number => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame < at ? 0 : spring({ frame: frame - at, fps, config: { damping, stiffness } });
};

/* ---------- A: blocks compile to code ---------- */

interface CodeFile {
  lines: string[];
  blocks: { blockId: string; from: number; to: number }[];
}
const replicator = code as unknown as CodeFile;

const C = SPOOKY;
const LOOK = { from: 6, to: 14, color: C.catSee };
const MAKE = { from: 15, to: 36, color: C.catMake };
const HIT = { from: 37, to: 43, color: C.catHit };
const BANDS = [LOOK, MAKE, HIT] as const;

const BlockCard: React.FC<{ at: number; color: string; label: string; indent?: boolean }> = ({ at, color, label, indent = false }) => {
  const pop = usePop(at);
  return (
    <div
      style={{
        marginLeft: indent ? 70 : 0,
        padding: '14px 32px',
        borderRadius: 24,
        background: color,
        color: C.canvas,
        fontSize: 54,
        fontWeight: 700,
        transform: `translateX(${(1 - pop) * -500}px) scale(${0.85 + 0.15 * pop})`,
        opacity: Math.min(1, pop * 3),
        width: indent ? 560 : 630,
        boxShadow: '0 8px 0 rgba(0,0,0,0.35)',
      }}
    >
      {label}
    </div>
  );
};

const BlocksToCode: React.FC = () => {
  const frame = useCurrentFrame();
  const visible = Math.floor(interpolate(frame, [100, 150], [0, replicator.lines.length], clamp));
  const tag = usePop(135, 8, 220);
  const title = usePop(2);
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: 80, top: 70, transform: `scale(${0.9 + 0.1 * title})`, transformOrigin: 'left top', opacity: Math.min(1, title * 2) }}>
        <div style={{ fontSize: 104, fontWeight: 700, lineHeight: 1.05 }}>Build with blocks.</div>
        <div style={{ fontSize: 60, color: C.inkSoft, marginTop: 10 }}>No assembly needed.</div>
      </div>

      <div style={{ position: 'absolute', left: 80, top: 360, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <BlockCard at={20} color={LOOK.color} label="Look around" />
        <BlockCard at={45} color={MAKE.color} label="If it is empty" />
        <BlockCard at={58} color={MAKE.color} label="Copy yourself" indent />
        <BlockCard at={78} color={HIT.color} label="If it is an enemy" />
        <BlockCard at={91} color={HIT.color} label="Attack" indent />
      </div>

      <div style={{ position: 'absolute', left: 80, top: 935, fontSize: 62, fontWeight: 700, color: C.peek, transform: `scale(${0.6 + 0.4 * tag})`, transformOrigin: 'left center', opacity: Math.min(1, tag * 3) }}>
        5 blocks → {replicator.lines.length} lines of code
      </div>

      <div
        style={{
          position: 'absolute',
          left: 960,
          top: 50,
          width: 900,
          height: 980,
          background: C.grout,
          border: `5px solid ${C.border}`,
          borderRadius: 28,
          padding: '20px 24px',
          overflow: 'hidden',
          fontFamily: MONO,
          fontSize: 17,
          lineHeight: '18.2px',
          opacity: interpolate(frame, [96, 108], [0, 1], clamp),
        }}
      >
        {replicator.lines.map((line, index) => {
          const lineNo = index + 1;
          const band = BANDS.find((b) => lineNo >= b.from && lineNo <= b.to);
          return (
            <div key={index} style={{ opacity: index < visible ? 1 : 0, background: band === undefined ? 'none' : `${band.color}33`, borderLeft: `6px solid ${band?.color ?? 'transparent'}`, paddingLeft: 10, whiteSpace: 'pre', color: C.ink, height: 18.2 }}>
              {line}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/* ---------- D: eight missions ---------- */

const MISSIONS = ['Wake up', 'Grow', 'Look after the family', 'Hard shell', 'Crack the shell', 'Small and quick', 'Beat the Replicator', 'Beat the Hunter'] as const;

const MissionTile: React.FC<{ index: number; title: string }> = ({ index, title }) => {
  const at = 18 + index * 5;
  const pop = usePop(at, 9, 220);
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        width: 840,
        height: 112,
        padding: '0 34px',
        borderRadius: 26,
        background: C.surface2,
        border: `4px solid ${C.border}`,
        fontSize: 48,
        fontWeight: 600,
        transform: `translateY(${(1 - pop) * 80}px)`,
        opacity: Math.min(1, pop * 3),
      }}
    >
      <span>
        <span style={{ color: C.peek, fontFamily: MONO, marginRight: 22 }}>{index + 1}</span>
        {title}
      </span>
      <span style={{ display: 'flex', gap: 4 }}>
        {[0, 1, 2].map((k) => (
          <Star key={k} at={at + 24 + k * 6} />
        ))}
      </span>
    </div>
  );
};

const Star: React.FC<{ at: number }> = ({ at }) => {
  const pop = usePop(at, 6, 260);
  return <span style={{ fontSize: 52, color: pop > 0.05 ? C.peek : C.surface3, display: 'inline-block', transform: `scale(${pop > 0.05 ? 0.7 + 0.5 * pop : 1}) rotate(${(1 - pop) * -50}deg)` }}>★</span>;
};

const Missions: React.FC = () => {
  const title = usePop(0);
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 90, textAlign: 'center', transform: `scale(${0.85 + 0.15 * title})`, opacity: Math.min(1, title * 2) }}>
        <div style={{ fontSize: 112, fontWeight: 700 }}>Learn it in 8 missions.</div>
        <div style={{ fontSize: 60, color: C.inkSoft }}>Earn up to three stars on each.</div>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 390, display: 'grid', gridTemplateColumns: '840px 840px', gridAutoFlow: 'column', gridTemplateRows: 'repeat(4, 112px)', gap: '24px 36px', justifyContent: 'center' }}>
        {MISSIONS.map((m, i) => (
          <MissionTile key={m} index={i} title={m} />
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** 13 seconds: blocks that compile to code, then eight missions. */
export const ModernScene: React.FC = () => (
  <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, overflow: 'hidden' }}>
    <CellFlicker density={0.035} opacity={0.1} />
    <Sequence from={14} durationInFrames={200} layout="none">
      <BlocksToCode />
    </Sequence>
    <Sequence from={214} durationInFrames={170} layout="none">
      <Missions />
    </Sequence>
    <Wipe from={0} to={14} mode="reveal" />
    <Wipe from={384} to={400} mode="cover" />
  </AbsoluteFill>
);