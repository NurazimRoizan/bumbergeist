import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { CellFlicker, Flash, Pop, Wipe } from '../components/motion';
import { GAME_NAME, GAME_URL } from '../config';
import { FONT, MONO, SPOOKY as C } from '../theme';

/** 4 seconds: the end card. The last frames hold still so your music can fade out under them. */
export const EndScene: React.FC = () => {
  const frame = useCurrentFrame();
  const settle = interpolate(frame, [0, 20], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <CellFlicker density={0.12} opacity={0.22 * (1 - 0.5 * settle)} />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22, textAlign: 'center' }}>
        <Pop at={10} fromScale={2.4}>
          <div style={{ fontSize: GAME_NAME.length > 14 ? 170 : 230, fontWeight: 700, lineHeight: 1, color: C.peek, textShadow: `0 12px 0 ${C.lock}` }}>{GAME_NAME}</div>
        </Pop>
        <Pop at={30} fromScale={1.4}>
          <div style={{ fontSize: 72, fontWeight: 600 }}>Resurrecting Darwin, the 1961 Bell Labs game.</div>
        </Pop>
        <Pop at={46} fromScale={1.4}>
          <div style={{ fontSize: 60, color: C.inkSoft }}>Based on the 1961 rules. Presets are our reconstructions.</div>
        </Pop>
        <Pop at={62} fromScale={1.3}>
          <div style={{ fontFamily: MONO, fontSize: 60, fontWeight: 700, color: C.go, marginTop: 20 }}>{GAME_URL}</div>
        </Pop>
        <Pop at={78} fromScale={1.2}>
          <div style={{ fontSize: 44, color: C.inkSoft, marginTop: 14 }}>Original Darwin: Vyssotsky, McIlroy and Morris, Bell Labs, 1961</div>
        </Pop>
      </div>
      <Flash at={10} />
      <Wipe from={0} to={14} mode="reveal" />
    </AbsoluteFill>
  );
};
