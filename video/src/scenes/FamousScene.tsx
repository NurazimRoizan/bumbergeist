import { AbsoluteFill, Sequence, interpolate, useCurrentFrame } from 'remotion';
import { CellFlicker, Wipe, usePop } from '../components/motion';
import { FONT, MONO, SPOOKY as C } from '../theme';

const BLUE = '#9ED8F5';
const ORANGE = '#FF8A1F';
const TEAL = '#5EEAD4';
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

const Title: React.FC<{ title: string; sub: string; color?: string }> = ({ title, sub, color = C.ink }) => {
  const pop = usePop(0, 11, 190);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 150, textAlign: 'center', transform: `scale(${0.88 + 0.12 * pop})`, opacity: Math.min(1, pop * 2) }}>
      <div style={{ fontSize: 112, fontWeight: 700, lineHeight: 1.05, color }}>{title}</div>
      <div style={{ fontSize: 60, marginTop: 10, color: C.inkSoft }}>{sub}</div>
    </div>
  );
};

const Banner: React.FC<{ at: number; text: string; color: string }> = ({ at, text, color }) => {
  const pop = usePop(at, 8, 220);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 110, textAlign: 'center', fontSize: 80, fontWeight: 700, color, transform: `scale(${0.5 + 0.5 * pop})`, opacity: Math.min(1, pop * 3) }}>{text}</div>
  );
};

/** One cell of a strip, centered at (x, y). */
const Cell: React.FC<{ x: number; y: number; size: number; fill: string; scale?: number; stroke?: string; opacity?: number }> = ({ x, y, size, fill, scale = 1, stroke, opacity = 1 }) => (
  <rect x={x - size / 2} y={y - size / 2} width={size} height={size} rx={size * 0.2} fill={fill} stroke={stroke ?? 'none'} strokeWidth={stroke === undefined ? 0 : 5} opacity={opacity} transform={`translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})`} />
);

const Ring: React.FC<{ x: number; y: number; at: number; color: string; r?: number }> = ({ x, y, at, color, r = 70 }) => {
  const frame = useCurrentFrame();
  const age = frame - at;
  if (age < 0 || age > 18) return null;
  const t = age / 18;
  return <circle cx={x} cy={y} r={r * (0.4 + t * 1.6)} fill="none" stroke={color} strokeWidth={10 * (1 - t) + 1} opacity={1 - t} />;
};

/* ---------- McIlroy's 15-cell killer ---------- */

const Killer: React.FC = () => {
  const frame = useCurrentFrame();
  const SZ = 78;
  const G = 12;
  const x0 = (1920 - (15 * (SZ + G) - G)) / 2 + SZ / 2;
  const Y = 610;
  const glow = 0.5 + 0.5 * Math.sin(frame * 0.35);
  const hits = [44, 66, 88, 110, 132].map((at, k) => ({ at, cell: [2, 11, 6, 13, 4][k] }));
  return (
    <AbsoluteFill>
      <Title title="McIlroy's 15-cell killer" sub="It can probe and kill. It cannot reproduce." color={C.catHit} />
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {Array.from({ length: 15 }, (_, i) => {
          const pop = Math.min(1, Math.max(0, (frame - 8 - i * 1.5) / 6));
          return <Cell key={i} x={x0 + i * (SZ + G)} y={Y} size={SZ} fill={BLUE} stroke={C.lock} scale={pop} />;
        })}
        <rect x={x0 - SZ / 2 - 14} y={Y - SZ / 2 - 14} width={15 * (SZ + G) - G + 28} height={SZ + 28} rx={26} fill="none" stroke={C.lock} strokeWidth={4 + 4 * glow} opacity={0.5 + 0.4 * glow} />
        {hits.map(({ at, cell }) => {
          const age = frame - at;
          if (age < 0 || age > 14) return null;
          const t = Math.min(1, age / 8);
          const x = x0 + cell * (SZ + G);
          return <circle key={at} cx={x} cy={Y - 260 + t * (260 - SZ * 0.9)} r={20} fill={ORANGE} opacity={age < 8 ? 1 : 0} />;
        })}
        {hits.map(({ at, cell }) => (
          <Ring key={`r${at}`} x={x0 + cell * (SZ + G)} y={Y} at={at + 8} color={C.lock} r={SZ} />
        ))}
        <text x={960} y={Y + 150} textAnchor="middle" fontSize={64} fontWeight={600} fill={C.ink} fontFamily={FONT}>
          Every cell protected. Smaller than the 20-cell limit.
        </text>
      </svg>
      <Banner at={150} text="Immortal. It won a few early rounds." color={C.go} />
    </AbsoluteFill>
  );
};

/* ---------- Morris's 44-cell adaptive hunter ---------- */

const ATTEMPTS = [
  { d: 3, at: 44, ok: false },
  { d: 5, at: 104, ok: false },
  { d: 7, at: 164, ok: true },
] as const;
const PROTECTED = [1, 3, 5, 9, 11];

const Hunter: React.FC = () => {
  const frame = useCurrentFrame();
  const SZ = 34;
  const G = 4;
  const x0 = (1920 - (44 * (SZ + G) - G)) / 2 + SZ / 2;
  const colX = (i: number): number => x0 + i * (SZ + G);
  const Y1 = 500;
  const Y2 = 650;
  const ENEMY = 24;
  const killedAt = 186;
  const current = [...ATTEMPTS].reverse().find((a) => frame >= a.at) ?? null;
  return (
    <AbsoluteFill>
      <Title title="Morris's 44-cell hunter" sub="It learns how deep to poke." color={C.catSee} />
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {Array.from({ length: 44 }, (_, i) => (
          <Cell key={i} x={colX(i)} y={Y1} size={SZ} fill={BLUE} scale={Math.min(1, Math.max(0, (frame - i * 0.4) / 6))} />
        ))}
        {Array.from({ length: 16 }, (_, k) => {
          const dead = frame >= killedAt;
          const isProtected = PROTECTED.includes(k);
          return <Cell key={k} x={colX(ENEMY + k)} y={Y2} size={SZ} fill={dead ? '#4A3C86' : ORANGE} stroke={isProtected && !dead ? C.lock : undefined} scale={dead ? 0.8 : 1} />;
        })}
        <text x={colX(22)} y={Y1 - 40} textAnchor="middle" fontSize={44} fontFamily={FONT} fontWeight={700} fill={BLUE}>
          hunter
        </text>
        <text x={colX(ENEMY + 8)} y={Y2 + 74} textAnchor="middle" fontSize={44} fontFamily={FONT} fontWeight={700} fill={ORANGE}>
          rival (locks = protected)
        </text>
        {ATTEMPTS.map((a) => {
          if (frame < a.at) return null;
          const t = interpolate(frame, [a.at, a.at + 14], [0, 1], clamp);
          const tx = colX(ENEMY + a.d);
          const fx = colX(22);
          const stay = a.ok ? true : frame < a.at + 34;
          return (
            <g key={a.d} opacity={stay ? 1 : 0.25}>
              <line x1={fx} y1={Y1 + SZ / 2} x2={fx + (tx - fx) * t} y2={Y1 + SZ / 2 + (Y2 - SZ / 2 - Y1 - SZ / 2) * t} stroke={a.ok ? C.go : C.peek} strokeWidth={8} strokeLinecap="round" />
            </g>
          );
        })}
        {ATTEMPTS.map((a) => (
          <Ring key={a.d} x={colX(ENEMY + a.d)} y={Y2} at={a.at + 14} color={a.ok ? C.go : C.danger} r={SZ * 1.6} />
        ))}
        <text x={960} y={Y2 + 175} textAnchor="middle" fontSize={72} fontWeight={700} fontFamily={MONO} fill={current === null ? C.inkSoft : current.ok ? C.go : C.danger}>
          {current === null ? 'poke distance: ?' : `poke ${current.d}: ${current.ok ? (frame >= current.at + 14 ? 'KILL ✓' : '...') : frame >= current.at + 14 ? 'control lost ✗' : '...'}`}
        </text>
      </svg>
      <Banner at={200} text="It remembers 7. Its copies inherit it." color={C.peek} />
    </AbsoluteFill>
  );
};

/* ---------- The two-sex flop ---------- */

const TwoSex: React.FC = () => {
  const frame = useCurrentFrame();
  const SZ = 64;
  const G = 10;
  const Y = 640;
  const left = 380;
  const right = 1920 - 380 - (6 * (SZ + G) - G);
  const kill = 100;
  const dead = frame >= kill + 8;
  const block = (x: number, color: string, label: string): React.ReactNode => (
    <g>
      {Array.from({ length: 6 }, (_, i) => (
        <Cell key={i} x={x + i * (SZ + G) + SZ / 2} y={Y} size={SZ} fill={dead ? '#4A3C86' : color} scale={dead ? interpolate(frame, [kill + 8, kill + 22], [1, 0.3], clamp) : 1} opacity={dead ? interpolate(frame, [kill + 8, kill + 30], [1, 0.25], clamp) : 1} />
      ))}
      <text x={x + (6 * (SZ + G) - G) / 2} y={Y + 120} textAnchor="middle" fontSize={56} fontWeight={700} fontFamily={FONT} fill={color}>
        {label}
      </text>
    </g>
  );
  const hunt = (frame % 36) / 36;
  return (
    <AbsoluteFill>
      <Title title="The two-sex flop" sub="Searchers find rivals. Breeders make copies." color={TEAL} />
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {block(left, TEAL, 'SEARCHER')}
        {block(right, '#C9B6FF', 'BREEDER')}
        {!dead && (
          <g>
            <line x1={left + 6 * (SZ + G) + 20} y1={Y} x2={right - 20} y2={Y} stroke={C.inkSoft} strokeWidth={6} strokeDasharray="14 14" />
            <circle cx={left + 6 * (SZ + G) + 20 + hunt * (right - left - 6 * (SZ + G) - 40)} cy={Y} r={16} fill={C.peek} />
          </g>
        )}
        <Ring x={left + 3 * (SZ + G)} y={Y} at={kill} color={C.danger} r={150} />
        {frame < kill && (
          <circle cx={left + 3 * (SZ + G)} cy={Y - 300 + interpolate(frame, [kill - 14, kill], [0, 300 - SZ], clamp)} r={22} fill={ORANGE} opacity={frame >= kill - 14 ? 1 : 0} />
        )}
        {!dead && (
          <text x={960} y={Y + 215} textAnchor="middle" fontSize={56} fontFamily={FONT} fontWeight={600} fill={C.inkSoft}>
            finding each other costs space
          </text>
        )}
      </svg>
      <Banner at={128} text="Kill one sex, lose the whole species." color={C.danger} />
    </AbsoluteFill>
  );
};

/* ---------- Three species ---------- */

const NODES = [
  { x: 560, y: 520, color: BLUE, label: 'A' },
  { x: 800, y: 880, color: ORANGE, label: 'B' },
  { x: 320, y: 880, color: '#7CF5B0', label: 'C' },
] as const;

const Cycle: React.FC = () => {
  const frame = useCurrentFrame();
  const phase = (n: number): number => 0.5 + 0.5 * Math.sin(frame / 22 + n * ((Math.PI * 2) / 3));
  return (
    <AbsoluteFill>
      <Title title="Three species? A cycle." sub="A beats B, B beats C, C beats A." color={C.catMake} />
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {NODES.map((from, i) => {
          const to = NODES[(i + 1) % 3];
          const t = ((frame / 50 + i / 3) % 1);
          return (
            <g key={i}>
              <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={C.inkSoft} strokeWidth={6} opacity={0.6} />
              <circle cx={from.x + (to.x - from.x) * t} cy={from.y + (to.y - from.y) * t} r={16} fill={from.color} />
            </g>
          );
        })}
        {NODES.map((n) => (
          <g key={n.label}>
            <circle cx={n.x} cy={n.y} r={78} fill={n.color} />
            <text x={n.x} y={n.y + 26} textAnchor="middle" fontSize={80} fontWeight={700} fontFamily={FONT} fill={C.canvas}>
              {n.label}
            </text>
          </g>
        ))}
        {NODES.map((n, i) => {
          const h = 70 + phase(i) * 300;
          return <rect key={n.label} x={1180 + i * 190} y={900 - h} width={130} height={h} rx={20} fill={n.color} />;
        })}
        <text x={1180 + 190 + 65} y={965} textAnchor="middle" fontSize={52} fontFamily={FONT} fontWeight={600} fill={C.inkSoft}>
          population over time
        </text>
      </svg>
    </AbsoluteFill>
  );
};

/** 30 seconds: the programs from the 1971 letter. Every beat holds long enough to read. */
export const FamousScene: React.FC = () => {
  const chip = usePop(14, 12, 160);
  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, overflow: 'hidden' }}>
      <CellFlicker density={0.035} opacity={0.1} />
      <Sequence from={14} durationInFrames={226} layout="none">
        <Killer />
      </Sequence>
      <Sequence from={240} durationInFrames={270} layout="none">
        <Hunter />
      </Sequence>
      <Sequence from={510} durationInFrames={200} layout="none">
        <TwoSex />
      </Sequence>
      <Sequence from={710} durationInFrames={174} layout="none">
        <Cycle />
      </Sequence>
      <div style={{ position: 'absolute', left: 60, top: 40, background: C.lock, color: C.canvas, fontSize: 44, fontWeight: 700, padding: '8px 28px', borderRadius: 16, transform: `translateX(${(1 - chip) * -500}px)` }}>
        FROM THE 1971 LETTER
      </div>
      <div style={{ position: 'absolute', right: 60, bottom: 30, fontSize: 32, color: C.inkSoft, opacity: 0.9 }}>McIlroy, Morris and Vyssotsky, Bell Labs</div>
      <Wipe from={0} to={14} mode="reveal" />
      <Wipe from={884} to={900} mode="cover" />
    </AbsoluteFill>
  );
};
