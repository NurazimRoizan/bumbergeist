import { AbsoluteFill, Sequence, interpolate, useCurrentFrame } from 'remotion';
import kiro from '../data/kiro.json';
import { CellFlicker, ExitUp, Flash, Pop, Wipe, usePop } from '../components/motion';
import { FONT, MONO, SPOOKY as C } from '../theme';

interface KiroData {
  specs: { name: string; done: number; total: number }[];
  tasksDone: number;
  tasksTotal: number;
  steering: string[];
  hooks: { name: string; trigger: string }[];
  tests: number;
  testFiles: number;
}
const data = kiro as unknown as KiroData;
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
const fmt = (n: number): string => Math.round(n).toLocaleString('en-US');

const Title: React.FC<{ title: string; sub: string; color?: string; size?: number }> = ({ title, sub, color = C.ink, size = 118 }) => {
  const pop = usePop(0, 11, 190);
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 110, textAlign: 'center', transform: `scale(${0.88 + 0.12 * pop})`, opacity: Math.min(1, pop * 2) }}>
      <div style={{ fontSize: size, fontWeight: 700, lineHeight: 1.05, color }}>{title}</div>
      <div style={{ fontSize: 60, marginTop: 10, color: C.inkSoft }}>{sub}</div>
    </div>
  );
};

/* ---------- 1. Specs ---------- */

const COLS = 5;

const SpecTile: React.FC<{ index: number; name: string; total: number }> = ({ index, name, total }) => {
  const frame = useCurrentFrame();
  const pop = usePop(24 + index * 2, 10, 220);
  const hero = name === 'darwin-1961';
  const pulse = hero ? 0.5 + 0.5 * Math.sin(frame * 0.4) : 0;
  return (
    <div
      style={{
        width: 360,
        height: 72,
        borderRadius: 20,
        padding: '8px 16px',
        background: hero ? C.surface3 : C.surface2,
        border: `4px solid ${hero ? C.lock : C.border}`,
        boxShadow: hero ? `0 0 ${20 + 24 * pulse}px ${C.lock}` : 'none',
        transform: `scale(${0.4 + 0.6 * pop})`,
        opacity: Math.min(1, pop * 3),
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <div style={{ fontFamily: MONO, fontSize: 22, fontWeight: 700, color: hero ? C.ink : C.inkSoft, whiteSpace: 'nowrap', overflow: 'hidden' }}>{name}</div>
      <div style={{ fontFamily: MONO, fontSize: 20, fontWeight: 600, color: C.catSee }}>{total} tasks</div>
    </div>
  );
};

const Specs: React.FC = () => {
  const frame = useCurrentFrame();
  const total = interpolate(frame, [64, 140], [0, data.tasksTotal], clamp);
  const counter = usePop(64, 9, 200);
  return (
    <AbsoluteFill>
      <Title title="Specs first." sub={`${data.specs.length} specs. Requirements, design, tasks.`} color={C.catSee} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 370, display: 'grid', gridTemplateColumns: `repeat(${COLS}, 360px)`, gap: 12, justifyContent: 'center' }}>
        {data.specs.map((spec, i) => (
          <SpecTile key={spec.name} index={i} name={spec.name} total={spec.total} />
        ))}
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 70, textAlign: 'center', fontSize: 76, fontWeight: 700, color: C.catSee, transform: `scale(${0.6 + 0.4 * counter})`, opacity: Math.min(1, counter * 3) }}>
        {fmt(total)} tasks created
      </div>
    </AbsoluteFill>
  );
};
/* ---------- 2. Steering ---------- */

const STEERING: Record<string, { label: string; color: string }> = {
  'product.md': { label: 'Who it is for', color: C.catMake },
  'structure.md': { label: 'Where code lives', color: C.catSee },
  'tech.md': { label: 'Rules that must hold', color: C.catHit },
  'references.md': { label: 'Where the facts are', color: C.catMove },
};

const SteeringCard: React.FC<{ file: string; at: number }> = ({ file, at }) => {
  const pop = usePop(at, 9, 210);
  const meta = STEERING[file] ?? { label: '', color: C.catSee };
  return (
    <div
      style={{
        width: 820,
        padding: '10px 30px',
        borderRadius: 24,
        background: C.surface2,
        borderLeft: `18px solid ${meta.color}`,
        transform: `translateX(${(1 - pop) * 700}px)`,
        opacity: Math.min(1, pop * 3),
      }}
    >
      <div style={{ fontFamily: MONO, fontSize: 38, fontWeight: 700, color: meta.color }}>{file}</div>
      <div style={{ fontSize: 52, fontWeight: 600 }}>{meta.label}</div>
    </div>
  );
};

const RULE = 'src/core/ stays pure TypeScript. No React. No Three.js.';

const Steering: React.FC = () => {
  const frame = useCurrentFrame();
  const typed = Math.floor(interpolate(frame, [84, 156], [0, RULE.length], clamp));
  const check = usePop(162, 8, 240);
  const order = ['product.md', 'structure.md', 'tech.md', 'references.md'].filter((f) => data.steering.includes(f));
  return (
    <AbsoluteFill>
      <Title title="Steering keeps agents on target." sub="Rules the agent reads every session." color={C.catHit} size={104} />
      <div style={{ position: 'absolute', left: 90, top: 400, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {order.map((file, i) => (
          <SteeringCard key={file} file={file} at={18 + i * 16} />
        ))}
      </div>
      <div style={{ position: 'absolute', left: 990, top: 420, width: 840, padding: '30px 36px', borderRadius: 28, background: C.grout, border: `5px solid ${C.border}`, fontFamily: MONO, fontSize: 46, lineHeight: 1.35 }}>
        <div style={{ color: C.inkSoft, fontSize: 36, marginBottom: 12 }}>structure.md</div>
        <span>{RULE.slice(0, typed)}</span>
        <span style={{ opacity: Math.floor(frame / 8) % 2 === 0 ? 1 : 0, color: C.peek }}>▌</span>
      </div>
      <div style={{ position: 'absolute', left: 990, top: 760, display: 'flex', alignItems: 'center', gap: 24, fontSize: 64, fontWeight: 700, color: C.go, transform: `scale(${0.5 + 0.5 * check})`, transformOrigin: 'left center', opacity: Math.min(1, check * 3) }}>
        <span style={{ display: 'inline-flex', width: 84, height: 84, borderRadius: 42, background: C.go, color: C.canvas, alignItems: 'center', justifyContent: 'center' }}>✓</span>
        Agents stay inside it
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 3. Hooks ---------- */

const HOOK_NOTES: Record<string, { line: string; color: string }> = {
  Stop: { line: 'Types, tests and rules checked before it can finish', color: C.catMove },
  PreToolUse: { line: 'No force push. No hard reset. No bulk delete', color: C.catHit },
};

const HookCard: React.FC<{ name: string; trigger: string; at: number }> = ({ name, trigger, at }) => {
  const pop = usePop(at, 9, 210);
  const note = HOOK_NOTES[trigger] ?? { line: '', color: C.catSee };
  return (
    <div
      style={{
        width: 860,
        padding: '16px 34px',
        borderRadius: 26,
        background: C.surface2,
        borderLeft: `18px solid ${note.color}`,
        transform: `translateX(${(1 - pop) * -700}px)`,
        opacity: Math.min(1, pop * 3),
      }}
    >
      <div style={{ fontFamily: MONO, fontSize: 38, fontWeight: 700, color: note.color }}>{trigger}</div>
      <div style={{ fontSize: 58, fontWeight: 700 }}>{name}</div>
      <div style={{ fontSize: 40, color: C.inkSoft, marginTop: 4 }}>{note.line}</div>
    </div>
  );
};

/** What the hooks said when they were tested for real (kiro-verify.mjs and kiro-guard.mjs). */
const LOG: { at: number; text: string; color: string; gap?: boolean }[] = [
  { at: 56, text: 'STOP HOOK', color: C.peek },
  { at: 66, text: "✗ src/core/ imports 'react'", color: C.danger },
  { at: 94, text: '→ the agent keeps working', color: C.inkSoft },
  { at: 118, text: 'PRE-TOOL HOOK', color: C.peek, gap: true },
  { at: 128, text: '✗ git reset --hard', color: C.danger },
  { at: 156, text: '→ blocked before it runs', color: C.inkSoft },
  { at: 176, text: '✓ checks pass, done', color: C.go, gap: true },
];

const Hooks: React.FC = () => {
  const frame = useCurrentFrame();
  const order = ['Stop', 'PreToolUse'];
  const hooks = [...data.hooks].sort((a, b) => order.indexOf(a.trigger) - order.indexOf(b.trigger));
  return (
    <AbsoluteFill>
      <Title title="Hooks guard every change." sub="Rules that run on their own." color={C.catMove} />
      <div style={{ position: 'absolute', left: 70, top: 400, display: 'flex', flexDirection: 'column', gap: 24 }}>
        {hooks.map((hook, i) => (
          <HookCard key={hook.name} name={hook.name} trigger={hook.trigger} at={18 + i * 18} />
        ))}
      </div>
      <div style={{ position: 'absolute', left: 990, top: 400, width: 870, height: 560, padding: '26px 34px', borderRadius: 28, background: C.grout, border: `5px solid ${C.border}`, fontFamily: MONO, fontSize: 40, lineHeight: 1.55 }}>
        {LOG.filter((line) => frame >= line.at).map((line) => (
          <div key={line.at} style={{ color: line.color, fontWeight: line.color === C.peek ? 700 : 500, marginTop: line.gap === true ? 14 : 0 }}>
            {line.text}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 4. Tests ---------- */

const DOTS = 15 * 8;

const Tests: React.FC = () => {
  const frame = useCurrentFrame();
  const count = interpolate(frame, [10, 100], [0, data.tests], { ...clamp });
  const lit = Math.floor(interpolate(frame, [10, 100], [0, DOTS], clamp));
  return (
    <AbsoluteFill>
      <Title title="Tests prove it." sub="Same seed, same game. Every time." color={C.go} />
      <div style={{ position: 'absolute', left: 130, top: 430 }}>
        <div style={{ fontSize: 200, fontWeight: 700, color: C.go, fontFamily: MONO, lineHeight: 1 }}>{fmt(count)}</div>
        <div style={{ fontSize: 64, fontWeight: 600, marginTop: 16 }}>automated tests</div>
        <div style={{ fontSize: 52, color: C.inkSoft, marginTop: 8 }}>in {data.testFiles} test files</div>
      </div>
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {Array.from({ length: DOTS }, (_, i) => {
          const x = 1010 + (i % 15) * 56;
          const y = 440 + Math.floor(i / 15) * 62;
          const on = i < lit;
          const jitter = on && i > lit - 6 ? 1.25 : 1;
          return <rect key={i} x={x} y={y} width={44} height={44} rx={10} fill={on ? C.go : C.surface2} transform={`translate(${x + 22} ${y + 22}) scale(${jitter}) translate(${-x - 22} ${-y - 22})`} />;
        })}
      </svg>
    </AbsoluteFill>
  );
};

/* ---------- 4. Closing slam ---------- */

const Closer: React.FC = () => (
  <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
    <ExitUp at={86}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, fontSize: 170, fontWeight: 700, lineHeight: 1 }}>
        <Pop at={0} fromScale={2.2}>
          <span style={{ color: C.catSee }}>Spec it.</span>
        </Pop>
        <Pop at={26} fromScale={2.2}>
          <span style={{ color: C.catHit }}>Steer it.</span>
        </Pop>
        <Pop at={52} fromScale={2.2}>
          <span style={{ color: C.go }}>Test it.</span>
        </Pop>
      </div>
    </ExitUp>
    <Flash at={0} />
    <Flash at={26} />
    <Flash at={52} />
  </AbsoluteFill>
);

/** 29 seconds: specs, steering, hooks, tests. Each beat holds long enough to read. */
export const KiroScene: React.FC = () => {
  const chip = usePop(14, 12, 160);
  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, overflow: 'hidden' }}>
      <CellFlicker density={0.035} opacity={0.1} />
      <Sequence from={14} durationInFrames={216} layout="none">
        <Specs />
      </Sequence>
      <Sequence from={230} durationInFrames={200} layout="none">
        <Steering />
      </Sequence>
      <Sequence from={430} durationInFrames={200} layout="none">
        <Hooks />
      </Sequence>
      <Sequence from={630} durationInFrames={150} layout="none">
        <Tests />
      </Sequence>
      <Sequence from={780} durationInFrames={90} layout="none">
        <Closer />
      </Sequence>
      <div style={{ position: 'absolute', left: 60, top: 40, background: C.lock, color: C.canvas, fontSize: 44, fontWeight: 700, padding: '8px 28px', borderRadius: 16, transform: `translateX(${(1 - chip) * -500}px)` }}>
        BUILT WITH KIRO
      </div>
      <Wipe from={0} to={14} mode="reveal" />
      <Wipe from={854} to={870} mode="cover" />
    </AbsoluteFill>
  );
};
