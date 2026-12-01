import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import raw from '../data/match.json';
import { Wipe } from '../components/motion';
import { FONT, MONO, SPOOKY as C } from '../theme';

interface Key {
  t: number;
  cells: string;
  cellsBySpecies: [number, number];
}
interface MatchEvent {
  t: number;
  k: 'kill' | 'claim' | 'probe';
  s: number;
  loc: number;
}
interface Match {
  arena: number;
  names: string[];
  total: number;
  winner: number | null;
  kills: number[];
  keys: Key[];
  events: MatchEvent[];
}
const match = raw as unknown as Match;

/* The arena (left) */
const COLS = 28;
const ROWS = Math.ceil(match.arena / COLS);
const CELL = 22;
const GAP = 2;
const PAD = 14;
const ARENA = { left: 60, top: 170 };
const ARENA_W = COLS * (CELL + GAP) - GAP + PAD * 2;
const ARENA_H = ROWS * (CELL + GAP) - GAP + PAD * 2;

/* The chart (right) */
const CHART = { left: 820, top: 300, width: 1040, height: 470 };
const MAX_CELLS = 720;

/* Timeline, in frames (16 seconds) */
const FIGHT_END = 30;
const PLAY_START = 30;
const PLAY_END = 390;
const RESULT_AT = 382;

const BLUE = '#9ED8F5';
const ORANGE = '#FF8A1F';

const CAPTIONS = [
  { from: 16, to: 96, color: C.ink, text: 'Two programs. One memory.' },
  { from: 96, to: 190, color: ORANGE, text: 'The rival takes over.' },
  { from: 190, to: 292, color: BLUE, text: 'Yours adapts and fights back.' },
  { from: 292, to: RESULT_AT, color: BLUE, text: 'Now yours takes the lead.' },
] as const;

const cellXY = (index: number): { x: number; y: number } => ({
  x: PAD + (index % COLS) * (CELL + GAP) + CELL / 2,
  y: PAD + Math.floor(index / COLS) * (CELL + GAP) + CELL / 2,
});

const cellColor = (digit: string): string => {
  if (digit === '1') return BLUE;
  if (digit === '2') return ORANGE;
  if (digit === '3') return '#4A3C86';
  return C.tile;
};

const chartPoint = (index: number, cells: number): { x: number; y: number } => ({
  x: (index / (match.keys.length - 1)) * CHART.width,
  y: CHART.height - (cells / MAX_CELLS) * CHART.height,
});

const lerpKey = (position: number): { a: number; b: number } => {
  const i = Math.min(match.keys.length - 2, Math.floor(position));
  const f = position - i;
  const k0 = match.keys[i].cellsBySpecies;
  const k1 = match.keys[i + 1].cellsBySpecies;
  return { a: k0[0] + (k1[0] - k0[0]) * f, b: k0[1] + (k1[1] - k0[1]) * f };
};

const lineThrough = (species: 0 | 1, position: number): string => {
  const whole = Math.floor(position);
  const pts: string[] = [];
  for (let i = 0; i <= whole; i += 1) {
    const p = chartPoint(i, match.keys[i].cellsBySpecies[species]);
    pts.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  }
  const now = lerpKey(position);
  const end = chartPoint(position, species === 0 ? now.a : now.b);
  pts.push(`${end.x.toFixed(1)},${end.y.toFixed(1)}`);
  return pts.join(' ');
};

/** The frame where the blue line first passes the orange one, found from the real data. */
const CROSS_INDEX = match.keys.findIndex((k, i) => i > 0 && k.cellsBySpecies[0] > k.cellsBySpecies[1] && match.keys[i - 1].cellsBySpecies[0] <= match.keys[i - 1].cellsBySpecies[1]);

const KillRing: React.FC<{ event: MatchEvent; age: number }> = ({ event, age }) => {
  const { x, y } = cellXY(event.loc);
  const t = Math.min(1, age / 16);
  return <circle cx={x} cy={y} r={CELL * (0.6 + t * 2.2)} fill="none" stroke={C.danger} strokeWidth={5 * (1 - t) + 1} opacity={1 - t} />;
};

export const MatchScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = interpolate(frame, [PLAY_START, PLAY_END], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const position = progress * (match.keys.length - 1);
  const key = match.keys[Math.min(match.keys.length - 1, Math.floor(position))];
  const now = lerpKey(position);
  const t = progress * match.total;
  const frameT = match.total / (PLAY_END - PLAY_START);

  const kills = match.events.filter((e) => e.k === 'kill' && e.t <= t && e.t > t - frameT * 14);
  const caption = CAPTIONS.find((c) => frame >= c.from && frame < c.to) ?? null;
  const capPop = caption === null ? 0 : spring({ frame: frame - caption.from, fps, config: { damping: 11, stiffness: 180 } });
  const resultPop = spring({ frame: frame - RESULT_AT, fps, config: { damping: 9, stiffness: 150 } });
  const intro = spring({ frame, fps, config: { damping: 10, stiffness: 140 } });
  const fightOut = interpolate(frame, [14, FIGHT_END], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const crossed = CROSS_INDEX >= 0 && position >= CROSS_INDEX;
  const crossPoint = CROSS_INDEX >= 0 ? chartPoint(CROSS_INDEX, match.keys[CROSS_INDEX].cellsBySpecies[0]) : { x: 0, y: 0 };
  const crossAge = crossed ? (position - CROSS_INDEX) / ((match.keys.length - 1) / (PLAY_END - PLAY_START)) : 0;
  const winner = match.winner !== null ? match.names[match.winner - 1] : '';

  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 60, top: 40, display: 'flex', alignItems: 'center', gap: 24, transform: `translateX(${(1 - intro) * -600}px)` }}>
        <div style={{ background: C.lock, color: C.canvas, fontSize: 44, fontWeight: 700, padding: '8px 28px', borderRadius: 16 }}>LIVE MATCH</div>
        <div style={{ fontSize: 48, fontWeight: 600 }}>Real engine. Real rules.</div>
      </div>

      {/* The arena */}
      <div style={{ position: 'absolute', left: ARENA.left, top: ARENA.top, transform: `scale(${0.9 + 0.1 * intro})`, transformOrigin: 'top left' }}>
        <svg width={ARENA_W} height={ARENA_H} style={{ background: C.grout, borderRadius: 24, border: `6px solid ${C.border}`, boxSizing: 'content-box' }}>
          {Array.from(key.cells).map((digit, index) => {
            const { x, y } = cellXY(index);
            return <rect key={index} x={x - CELL / 2} y={y - CELL / 2} width={CELL} height={CELL} rx={5} fill={cellColor(digit)} />;
          })}
          {kills.map((e) => (
            <KillRing key={`${e.t}-${e.loc}`} event={e} age={(t - e.t) / frameT} />
          ))}
        </svg>
      </div>

      {/* Who is who */}
      <div style={{ position: 'absolute', left: ARENA.left, top: ARENA.top + ARENA_H + 40, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 50, fontWeight: 600 }}>
        <div>
          <span style={{ color: BLUE }}>■</span> 👻 Your program
        </div>
        <div>
          <span style={{ color: ORANGE }}>■</span> 🎃 The rival
        </div>
      </div>

      {/* Numbers and the chart */}
      <div style={{ position: 'absolute', left: CHART.left, top: 150, width: CHART.width, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <div style={{ fontSize: 42, color: C.inkSoft }}>Your cells</div>
          <div style={{ fontSize: 112, fontWeight: 700, color: BLUE, fontFamily: MONO, lineHeight: 1 }}>{Math.round(now.a)}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 42, color: C.inkSoft }}>Rival cells</div>
          <div style={{ fontSize: 112, fontWeight: 700, color: ORANGE, fontFamily: MONO, lineHeight: 1 }}>{Math.round(now.b)}</div>
        </div>
      </div>

      <svg width={CHART.width + 40} height={CHART.height + 40} style={{ position: 'absolute', left: CHART.left - 20, top: CHART.top - 20, overflow: 'visible' }}>
        <g transform="translate(20 20)">
          <rect x={0} y={0} width={CHART.width} height={CHART.height} rx={20} fill={C.grout} />
          {[0, 0.5, 1].map((f) => (
            <line key={f} x1={0} x2={CHART.width} y1={CHART.height * f} y2={CHART.height * f} stroke={C.border} strokeWidth={2} opacity={0.5} />
          ))}
          <polyline points={lineThrough(1, position)} fill="none" stroke={ORANGE} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
          <polyline points={lineThrough(0, position)} fill="none" stroke={BLUE} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={chartPoint(position, now.b).x} cy={chartPoint(position, now.b).y} r={14} fill={ORANGE} />
          <circle cx={chartPoint(position, now.a).x} cy={chartPoint(position, now.a).y} r={14} fill={BLUE} />
          {crossed && crossAge < 1.5 && (
            <circle cx={crossPoint.x} cy={crossPoint.y} r={26 + crossAge * 60} fill="none" stroke={C.peek} strokeWidth={8 * (1 - crossAge / 1.5) + 1} opacity={1 - crossAge / 1.5} />
          )}
          <text x={18} y={50} fontSize={38} fill={C.inkSoft} fontFamily={FONT}>
            cells held over time →
          </text>
        </g>
      </svg>

      {/* One caption at a time */}
      <div style={{ position: 'absolute', left: CHART.left, top: 830, width: CHART.width, textAlign: 'center' }}>
        {caption !== null && frame < RESULT_AT && (
          <div style={{ fontSize: 76, fontWeight: 700, color: caption.color, transform: `scale(${0.9 + 0.1 * capPop})`, opacity: Math.min(1, capPop * 2) }}>{caption.text}</div>
        )}
        {frame >= RESULT_AT && (
          <div style={{ transform: `scale(${0.7 + 0.3 * resultPop})`, opacity: Math.min(1, resultPop * 2) }}>
            <div style={{ fontSize: 84, fontWeight: 700, color: C.go }}>{winner} wins.</div>
            <div style={{ fontSize: 56, color: C.ink }}>
              {match.kills[0]} kills to {match.kills[1]}. No player input.
            </div>
          </div>
        )}
      </div>

      <div style={{ position: 'absolute', right: 60, bottom: 30, fontSize: 32, color: C.inkSoft }}>Presets are our reconstructions of the 1961 programs.</div>

      {frame < FIGHT_END && (
        <AbsoluteFill style={{ background: C.lock, alignItems: 'center', justifyContent: 'center', opacity: fightOut }}>
          <div style={{ fontSize: 200, fontWeight: 700, color: C.canvas, transform: `scale(${0.6 + 0.4 * intro})` }}>FIGHT!</div>
        </AbsoluteFill>
      )}

      <Wipe from={464} to={480} mode="cover" />
    </AbsoluteFill>
  );
};
