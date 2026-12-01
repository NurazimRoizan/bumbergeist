import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT, SPOOKY } from '../theme';

export const Placeholder: React.FC<{ title: string; line: string }> = ({ title, line }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 9, stiffness: 160 } });
  return (
    <AbsoluteFill style={{ background: SPOOKY.canvas, alignItems: 'center', justifyContent: 'center', fontFamily: FONT, color: SPOOKY.ink }}>
      <div style={{ transform: `scale(${0.6 + 0.4 * pop})`, textAlign: 'center' }}>
        <div style={{ fontSize: 120, fontWeight: 700, color: SPOOKY.peek }}>{title}</div>
        <div style={{ fontSize: 56, marginTop: 24, color: SPOOKY.inkSoft }}>{line}</div>
      </div>
    </AbsoluteFill>
  );
};
