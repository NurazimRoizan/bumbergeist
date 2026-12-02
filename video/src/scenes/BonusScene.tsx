import { AbsoluteFill, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { CellFlicker, Pop, Wipe } from '../components/motion';
import { FONT, SPOOKY as C } from '../theme';
import { BONUS_CLIPS, BONUS_FRAMES, BONUS_LEAD } from './bonusClips';

const FADE = 6;
const VIDEO_H = 800;
const VIDEO_W = (VIDEO_H * 1920) / 1200;

const Clip: React.FC<{ file: string; from: number; length: number }> = ({ file, from, length }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, FADE, length - FADE, length], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <OffthreadVideo
      src={staticFile(file)}
      startFrom={from}
      muted
      style={{ width: VIDEO_W, height: VIDEO_H, objectFit: 'cover', opacity }}
    />
  );
};

/** The campaign bonus: four screen recordings in a frame, a chip naming each step, and one caption. */
export const BonusScene: React.FC = () => {
  const frame = useCurrentFrame();
  const captionIn = interpolate(frame, [BONUS_LEAD - 6, BONUS_LEAD + 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const stageIn = interpolate(frame, [BONUS_LEAD - 8, BONUS_LEAD + 4], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  let cursor = BONUS_LEAD;
  const clips = BONUS_CLIPS.map((clip) => {
    const length = clip.to - clip.from;
    const start = cursor;
    cursor += length;
    return { clip, start, length };
  });

  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, alignItems: 'center', overflow: 'hidden' }}>
      <CellFlicker density={0.1} opacity={0.14} />

      <Sequence from={0} durationInFrames={BONUS_LEAD + 6}>
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: 1 - stageIn }}>
          <Pop at={4} fromScale={1.8}>
            <div style={{ fontSize: 150, fontWeight: 700, color: C.peek, textShadow: `0 10px 0 ${C.lock}` }}>Bonus: for the kids</div>
          </Pop>
        </AbsoluteFill>
      </Sequence>

      <div style={{ opacity: stageIn, position: 'absolute', top: 120, width: VIDEO_W, height: VIDEO_H, borderRadius: 28, overflow: 'hidden', border: `6px solid ${C.peek}`, boxSizing: 'content-box', background: '#000' }}>
        {clips.map(({ clip, start, length }) => (
          <Sequence key={clip.file} from={start} durationInFrames={length}>
            <Clip file={clip.file} from={clip.from} length={length} />
          </Sequence>
        ))}
      </div>

      {clips.map(({ clip, start, length }) => (
        <Sequence key={clip.label} from={start} durationInFrames={length}>
          <div style={{ position: 'absolute', top: 28, left: 0, right: 0, textAlign: 'center', fontSize: 56, fontWeight: 700, color: C.go, opacity: stageIn }}>
            <Pop at={0} fromScale={1.3}>{clip.label}</Pop>
          </div>
        </Sequence>
      ))}

      <div style={{ position: 'absolute', bottom: 34, fontSize: 64, fontWeight: 600, opacity: captionIn, transform: `translateY(${(1 - captionIn) * 20}px)` }}>
        Same idea, for ages 5 and up.
      </div>

      <Wipe from={BONUS_FRAMES - 16} to={BONUS_FRAMES} mode="cover" />
      <Wipe from={0} to={10} mode="reveal" />
    </AbsoluteFill>
  );
};
