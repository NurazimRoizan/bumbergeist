import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { CellFlicker, ExitUp, Flash, Pop, Wipe, shakeAt } from '../components/motion';
import { GAME_NAME } from '../config';
import { FONT, SPOOKY as C } from '../theme';

const HITS = [34, 110, 128, 146, 214, 236] as const;
const line: React.CSSProperties = { fontWeight: 700, lineHeight: 1.05, textAlign: 'center' };

/**
 * 10 seconds, before the 1961 hook: the game's name, the category, and the one-line claim.
 * Each beat holds for at least three seconds so it can be read.
 */
export const IntroScene: React.FC = () => {
  const frame = useCurrentFrame();
  const shake = shakeAt(frame, HITS, 7);
  const fade = interpolate(frame, [0, 24], [0, 1], { extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, overflow: 'hidden' }}>
      <div style={{ opacity: fade }}>
        <CellFlicker density={0.06} opacity={0.2} />
      </div>

      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', transform: `translate(${shake.x}px, ${shake.y}px)` }}>
        {/* 1. The name and the category (about 3.5 s) */}
        <ExitUp at={108}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 36 }}>
            <Pop at={20} fromScale={1.6}>
              <div style={{ background: C.lock, color: C.canvas, fontSize: 64, fontWeight: 700, padding: '10px 40px', borderRadius: 20, letterSpacing: 3 }}>KIROWEEN · RESURRECTION</div>
            </Pop>
            <Pop at={34} fromScale={2.6}>
              <div style={{ ...line, fontSize: GAME_NAME.length > 14 ? 170 : 230, color: C.peek, textShadow: `0 12px 0 ${C.lock}` }}>{GAME_NAME}</div>
            </Pop>
          </div>
        </ExitUp>

        {/* 2. The claim (about 4 s) */}
        {frame >= 110 && (
          <ExitUp at={212}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 28 }}>
              <Pop at={110} fromScale={1.8}>
                <div style={{ ...line, fontSize: 130 }}>I'm resurrecting</div>
              </Pop>
              <Pop at={128} fromScale={2}>
                <div style={{ ...line, fontSize: 150, color: C.go }}>the first ever</div>
              </Pop>
              <Pop at={146} fromScale={2.2}>
                <div style={{ ...line, fontSize: 190, color: C.catSee, textShadow: `0 10px 0 ${C.lock}` }}>programming game.</div>
              </Pop>
            </div>
          </ExitUp>
        )}

        {/* 3. The clarification (about 3 s) */}
        {frame >= 214 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24 }}>
            <Pop at={214} fromScale={2}>
              <div style={{ ...line, fontSize: 150 }}>
                Yes, <span style={{ color: C.catSee }}>programming</span> game.
              </div>
            </Pop>
            <Pop at={236} fromScale={2}>
              <div style={{ ...line, fontSize: 130, color: C.inkSoft }}>
                Not a <span style={{ textDecoration: 'line-through', textDecorationThickness: 10, textDecorationColor: C.lock }}>regular</span> game.
              </div>
            </Pop>
          </div>
        )}
      </AbsoluteFill>

      {HITS.map((hit) => (
        <Flash key={hit} at={hit} />
      ))}
      <Wipe from={284} to={300} mode="cover" />
    </AbsoluteFill>
  );
};
