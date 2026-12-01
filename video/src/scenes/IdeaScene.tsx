import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { CellFlicker, Wipe } from '../components/motion';
import { FONT, MONO, SPOOKY as C } from '../theme';

const N = 36;
const SZ = 44;
const GAP = 4;
const X0 = (1920 - (N * (SZ + GAP) - GAP)) / 2;
const Y = 560;
const BLUE = '#9ED8F5';
const ORANGE = '#FF8A1F';
const CORPSE = '#4A3C86';

const cx = (i: number): number => X0 + i * (SZ + GAP) + SZ / 2;

interface Caption {
  from: number;
  to: number;
  title: string;
  sub?: string;
  call?: { name: 'PROBE' | 'KILL' | 'CLAIM'; color: string };
}

const CAPTIONS: readonly Caption[] = [
  { from: 14, to: 130, title: 'The arena is just memory.', sub: 'One strip of cells. Programs live inside it.' },
  { from: 130, to: 270, title: 'Two programs. One strip.', sub: 'Yours is blue. The rival is orange.' },
  { from: 270, to: 335, title: 'Peek at a cell.', sub: 'Free space? A rival?', call: { name: 'PROBE', color: C.catSee } },
  { from: 335, to: 405, title: 'Wipe out the rival.', sub: 'Gone, whoever it was.', call: { name: 'KILL', color: C.catHit } },
  { from: 405, to: 480, title: 'Copy yourself into the gap.', sub: 'Your program spreads.', call: { name: 'CLAIM', color: C.catMove } },
  { from: 480, to: 548, title: 'Probe a protected cell?', sub: 'Control changes hands.' },
  { from: 548, to: 600, title: 'Last species standing wins.' },
];

interface CellView {
  fill: string;
  scale: number;
  stroke?: string;
  mark?: string;
}

const useCells = (): CellView[] => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = (delay: number): number => (frame < delay ? 0 : spring({ frame: frame - delay, fps, config: { damping: 10, stiffness: 200 } }));
  const cells: CellView[] = [];

  for (let i = 0; i < N; i += 1) {
    cells.push({ fill: C.tile, scale: pop(14 + i * 2) });
  }

  const showBlock = (from: number, size: number, color: string, start: number): void => {
    for (let k = 0; k < size; k += 1) {
      const s = pop(start + k * 3);
      if (s > 0.01) cells[from + k] = { fill: color, scale: s };
    }
  };

  if (frame < 480) {
    showBlock(2, 8, BLUE, 140);
    showBlock(18, 8, ORANGE, 175);
    // KILL: red flash, then the rival becomes leftovers.
    if (frame >= 335 && frame < 405) {
      for (let k = 0; k < 8; k += 1) {
        const bang = frame < 350 ? C.danger : CORPSE;
        cells[18 + k] = { fill: bang, scale: frame < 350 ? 1.18 : interpolate(frame, [350, 365], [1.18, 0.8], { extrapolateRight: 'clamp' }) };
      }
    }
    // CLAIM: blue copy fills the gap one cell at a time.
    if (frame >= 405) {
      for (let k = 0; k < 8; k += 1) {
        const s = pop(405 + k * 4);
        cells[18 + k] = s > 0.01 ? { fill: BLUE, scale: s } : { fill: CORPSE, scale: 0.8 };
      }
    }
  } else {
    // Protected-cell demo on a fresh strip.
    showBlock(4, 8, BLUE, 484);
    showBlock(22, 8, ORANGE, 490);
    for (const k of [2, 4, 6]) {
      if (cells[4 + k].fill === BLUE) cells[4 + k] = { ...cells[4 + k], stroke: C.lock, mark: '🔒' };
    }
  }
  return cells;
};

const Blast: React.FC<{ i: number; at: number; color: string }> = ({ i, at, color }) => {
  const frame = useCurrentFrame();
  const age = frame - at;
  if (age < 0 || age > 18) return null;
  const t = age / 18;
  return <circle cx={cx(i)} cy={Y} r={SZ * (0.5 + t * 2.4)} fill="none" stroke={color} strokeWidth={10 * (1 - t) + 1} opacity={1 - t} />;
};

const Chip: React.FC<{ label: string; color: string; active: boolean }> = ({ label, color, active }) => (
  <div
    style={{
      fontFamily: MONO,
      fontSize: 56,
      fontWeight: 700,
      padding: '10px 36px',
      borderRadius: 20,
      background: active ? color : C.surface2,
      color: active ? C.canvas : C.inkSoft,
      transform: `scale(${active ? 1.14 : 1})`,
      boxShadow: active ? `0 0 44px ${color}` : 'none',
    }}
  >
    {label}
  </div>
);

/** 20 seconds: the arena is memory, two programs share it, three calls, protected cells. */
export const IdeaScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cells = useCells();
  const caption = CAPTIONS.find((c) => frame >= c.from && frame < c.to) ?? CAPTIONS[0];
  const capPop = spring({ frame: frame - caption.from, fps, config: { damping: 10, stiffness: 200 } });
  const activeCall = caption.call?.name ?? null;

  // PROBE: a scanner ring walks from your program to the rival.
  const scanT = interpolate(frame, [272, 305], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const scanner = 10 + 8 * scanT;

  // Protected demo: control starts with the orange block, then passes to the blue one at frame 530.
  const inProtected = frame >= 480;
  const handed = frame >= 530;
  const arc = interpolate(frame, [504, 530], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const ringFrom = handed ? 4 : 22;
  const ringPulse = 0.5 + 0.5 * Math.sin(frame * 0.6);

  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, overflow: 'hidden' }}>
      <CellFlicker density={0.04} opacity={0.12} />

      <div style={{ position: 'absolute', left: 0, right: 0, top: 70, textAlign: 'center', transform: `scale(${0.9 + 0.1 * capPop})`, opacity: Math.min(1, capPop * 2) }}>
        <div style={{ fontSize: 120, fontWeight: 700, color: caption.call?.color ?? C.ink, lineHeight: 1.05 }}>{caption.title}</div>
        {caption.sub !== undefined && <div style={{ fontSize: 64, marginTop: 14, color: C.inkSoft }}>{caption.sub}</div>}
      </div>

      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {/* the two ends of memory */}
        <text x={X0} y={Y - 70} fontSize={40} fill={C.inkSoft} fontFamily={MONO} opacity={interpolate(frame, [40, 70], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}>
          cell 0
        </text>
        <text x={X0 + N * (SZ + GAP) - GAP} y={Y - 70} fontSize={40} fill={C.inkSoft} fontFamily={MONO} textAnchor="end" opacity={interpolate(frame, [70, 100], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}>
          end of memory
        </text>

        {cells.map((cell, i) => (
          <g key={i} transform={`translate(${cx(i)} ${Y}) scale(${cell.scale})`}>
            <rect x={-SZ / 2} y={-SZ / 2} width={SZ} height={SZ} rx={9} fill={cell.fill} stroke={cell.stroke ?? 'none'} strokeWidth={cell.stroke === undefined ? 0 : 5} />
            {cell.mark !== undefined && (
              <text y={9} fontSize={26} textAnchor="middle">
                {cell.mark}
              </text>
            )}
          </g>
        ))}

        {/* labels under the two programs */}
        {frame >= 150 && frame < 480 && (
          <>
            <text x={cx(2)} y={Y + 110} fontSize={52} fontWeight={700} fill={BLUE} fontFamily={FONT}>
              YOUR PROGRAM
            </text>
            <text x={cx(18)} y={Y + 110} fontSize={52} fontWeight={700} fill={ORANGE} fontFamily={FONT} opacity={frame < 405 ? 1 : 0.35}>
              {frame < 335 ? 'RIVAL' : frame < 405 ? 'GONE' : 'RIVAL'}
            </text>
          </>
        )}

        {frame >= 270 && frame < 335 && (
          <g>
            <circle cx={cx(scanner)} cy={Y} r={SZ * 0.75} fill="none" stroke={C.peek} strokeWidth={7} />
            <circle cx={cx(scanner)} cy={Y} r={SZ * (0.8 + 0.4 * ringPulse)} fill="none" stroke={C.peek} strokeWidth={3} opacity={0.5} />
          </g>
        )}
        <Blast i={21} at={336} color={C.danger} />
        <Blast i={18} at={338} color={C.danger} />
        <Blast i={25} at={340} color={C.danger} />
        {Array.from({ length: 8 }, (_, k) => (
          <Blast key={k} i={18 + k} at={405 + k * 4} color={C.go} />
        ))}

        {inProtected && (
          <g>
            <rect
              x={cx(ringFrom) - SZ / 2 - 8}
              y={Y - SZ / 2 - 8}
              width={8 * (SZ + GAP) - GAP + 16}
              height={SZ + 16}
              rx={16}
              fill="none"
              stroke={C.peek}
              strokeWidth={5 + 3 * ringPulse}
              style={{ filter: `drop-shadow(0 0 ${12 + 10 * ringPulse}px ${C.peek})` }}
            />
            <path
              d={`M ${cx(22)} ${Y - 40} Q ${(cx(22) + cx(8)) / 2} ${Y - 300} ${cx(8)} ${Y - 40}`}
              fill="none"
              stroke={C.lock}
              strokeWidth={9}
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray={1}
              strokeDashoffset={1 - arc}
            />
            <text x={cx(22)} y={Y + 110} fontSize={52} fontWeight={700} fill={ORANGE} fontFamily={FONT}>
              RIVAL
            </text>
            <text x={cx(4)} y={Y + 110} fontSize={52} fontWeight={700} fill={BLUE} fontFamily={FONT}>
              YOU
            </text>
            {handed && (
              <text x={(cx(4) + cx(22)) / 2} y={Y + 200} fontSize={60} fontWeight={700} fill={C.peek} fontFamily={FONT} textAnchor="middle">
                CONTROL PASSES
              </text>
            )}
          </g>
        )}
        <Blast i={8} at={530} color={C.lock} />
      </svg>

      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 90, display: 'flex', justifyContent: 'center', gap: 36, opacity: frame >= 255 && frame < 480 ? 1 : 0 }}>
        <Chip label="PROBE" color={C.catSee} active={activeCall === 'PROBE'} />
        <Chip label="KILL" color={C.catHit} active={activeCall === 'KILL'} />
        <Chip label="CLAIM" color={C.catMove} active={activeCall === 'CLAIM'} />
      </div>

      <Wipe from={0} to={14} mode="reveal" />
      <Wipe from={584} to={600} mode="cover" />
    </AbsoluteFill>
  );
};
