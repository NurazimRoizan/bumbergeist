import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from 'remotion';
import { CellFlicker, ExitUp, Flash, Pop, Wipe, shakeAt } from '../components/motion';
import { FONT, SPOOKY as C } from '../theme';

/** The one big beat: DOES. lands here, with the only shake and the only confetti. */
const PUNCH = 118;
const HITS = [PUNCH] as const;
const CONFETTI = 46;
const COLORS = ['#9ED8F5', '#FF8A1F', C.peek, C.lock, C.go] as const;

const Confetti: React.FC = () => {
  const frame = useCurrentFrame();
  const age = frame - PUNCH;
  if (age < 0 || age > 50) return null;
  return (
    <>
      {Array.from({ length: CONFETTI }, (_, i) => {
        const angle = random(`ca${i}`) * Math.PI * 2;
        const speed = 14 + random(`cs${i}`) * 26;
        const x = 960 + Math.cos(angle) * speed * age;
        const y = 600 + Math.sin(angle) * speed * age + 0.5 * age * age * 0.9;
        const size = 22 + random(`cz${i}`) * 26;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: size,
              height: size,
              borderRadius: 8,
              background: COLORS[i % COLORS.length],
              transform: `rotate(${age * (random(`cr${i}`) * 30 - 15)}deg)`,
              opacity: interpolate(age, [30, 50], [1, 0], { extrapolateLeft: 'clamp' }),
            }}
          />
        );
      })}
    </>
  );
};

const line: React.CSSProperties = { fontWeight: 700, lineHeight: 1, textAlign: 'center', whiteSpace: 'nowrap' };

/** A quick slide up and fade in. No bounce, so the only bounce in the hook is the last word. */
const Slide: React.FC<{ at: number; children: React.ReactNode }> = ({ at, children }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [at, at + 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  return <div style={{ opacity: t, transform: `translateY(${(1 - t) * 50}px)` }}>{children}</div>;
};

/** "don't" with a strike that draws itself across the word. */
const Struck: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const w = interpolate(frame, [at, at + 12], [0, 100], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.quad) });
  return (
    <span style={{ position: 'relative', color: C.lock }}>
      don't
      <span style={{ position: 'absolute', left: 0, top: '54%', height: 12, width: `${w}%`, background: C.lock, borderRadius: 6 }} />
    </span>
  );
};

/** 6 seconds: "1961. Bell Labs. A game where you don't play. Your program does." */
export const HookScene: React.FC = () => {
  const frame = useCurrentFrame();
  const shake = shakeAt(frame, HITS);
  const fade = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: 'clamp' });
  const density = frame >= PUNCH ? 0.2 : 0.07;

  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, overflow: 'hidden' }}>
      <div style={{ opacity: fade }}>
        <CellFlicker density={density} opacity={frame >= PUNCH ? 0.28 : 0.22} />
      </div>

      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <ExitUp at={50}>
          <Slide at={6}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 56 }}>
              <div style={{ ...line, fontSize: 300, color: C.peek, textShadow: `0 10px 0 ${C.lock}` }}>1961</div>
              <div style={{ ...line, fontSize: 140, letterSpacing: 6 }}>BELL LABS</div>
            </div>
          </Slide>
        </ExitUp>

        {frame >= 54 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40 }}>
            <Slide at={54}>
              <div style={{ ...line, fontSize: 112 }}>
                A game where you <Struck at={72} /> play.
              </div>
            </Slide>
            {frame >= 94 && (
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 36 }}>
                <Slide at={94}>
                  <div style={{ ...line, fontSize: 130 }}>Your program</div>
                </Slide>
                {frame >= PUNCH && (
                  <Pop at={PUNCH} fromScale={2.4}>
                    <div style={{ ...line, fontSize: 300, color: C.go, textShadow: `0 10px 0 ${C.catProtect}` }}>DOES.</div>
                  </Pop>
                )}
              </div>
            )}
          </div>
        )}
      </AbsoluteFill>

      <Confetti />
      <Flash at={PUNCH} />
      <Wipe from={0} to={10} mode="reveal" />
      <Wipe from={164} to={180} mode="cover" />
    </AbsoluteFill>
  );
};