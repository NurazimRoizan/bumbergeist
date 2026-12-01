import { AbsoluteFill, interpolate, random, useCurrentFrame } from 'remotion';
import { CellFlicker, ExitUp, Flash, Pop, Wipe, shakeAt } from '../components/motion';
import { FONT, SPOOKY as C } from '../theme';

const HITS = [30, 95, 160, 180, 232, 255] as const;
const CONFETTI = 46;
const COLORS = ['#9ED8F5', '#FF8A1F', C.peek, C.lock, C.go] as const;

const Confetti: React.FC = () => {
  const frame = useCurrentFrame();
  const age = frame - 255;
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

/** 10 seconds: "1961. Bell Labs. A game where you don't play. Your program does." */
export const HookScene: React.FC = () => {
  const frame = useCurrentFrame();
  const shake = shakeAt(frame, HITS);
  const fade = interpolate(frame, [0, 30], [0, 1], { extrapolateRight: 'clamp' });
  const density = frame >= 230 ? 0.2 : 0.07;

  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, overflow: 'hidden' }}>
      <div style={{ opacity: fade }}>
        <CellFlicker density={density} opacity={frame >= 230 ? 0.28 : 0.22} />
      </div>

      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        <ExitUp at={160}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
            <Pop at={30}>
              <div style={{ ...line, fontSize: 400, color: C.peek, textShadow: `0 12px 0 ${C.lock}` }}>1961</div>
            </Pop>
            <Pop at={95}>
              <div style={{ ...line, fontSize: 150, letterSpacing: 6 }}>BELL LABS</div>
            </Pop>
          </div>
        </ExitUp>

        {frame >= 160 && (
          <ExitUp at={232}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 }}>
              <Pop at={160} fromScale={1.8}>
                <div style={{ ...line, fontSize: 140 }}>A game where</div>
              </Pop>
              <Pop at={180} fromScale={1.8}>
                <div style={{ ...line, fontSize: 170 }}>
                  you <span style={{ color: C.lock, textDecoration: 'line-through', textDecorationThickness: 12 }}>don't</span> play.
                </div>
              </Pop>
            </div>
          </ExitUp>
        )}

        {frame >= 232 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <Pop at={232} fromScale={1.8}>
              <div style={{ ...line, fontSize: 150 }}>Your program</div>
            </Pop>
            <Pop at={255} fromScale={3}>
              <div style={{ ...line, fontSize: 380, color: C.go, textShadow: `0 12px 0 ${C.catProtect}` }}>DOES.</div>
            </Pop>
          </div>
        )}
      </AbsoluteFill>

      <Confetti />
      {HITS.map((hit) => (
        <Flash key={hit} at={hit} />
      ))}
      <Wipe from={0} to={14} mode="reveal" />
      <Wipe from={284} to={300} mode="cover" />
    </AbsoluteFill>
  );
};
