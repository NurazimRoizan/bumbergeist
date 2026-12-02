import { Audio, Sequence, interpolate, staticFile } from 'remotion';
import { TOTAL_FRAMES } from './timeline';

/** Pixabay track, royalty-free, no attribution required. It is shorter than the video, so it loops with a crossfade. */
const SRC = 'jazz-bg.mp3';
const TRACK_FRAMES = 4201; // 140.04 s at 30 fps
const CROSSFADE = 60; // 2 s overlap where the second pass fades in
const FADE_IN = 30; // 1 s at the very start
const FADE_OUT = 75; // 2.5 s at the very end, under the end card
/** Overall level, 0 to 1. The video has no other audio, so this is the only level to tune. */
const LEVEL = 0.25;

const SECOND_START = TRACK_FRAMES - CROSSFADE;

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Level at a frame counted from the start of the whole video, before the per-pass fades. */
const master = (abs: number): number =>
  LEVEL * interpolate(abs, [0, FADE_IN], [0, 1], clamp) * interpolate(abs, [TOTAL_FRAMES - FADE_OUT, TOTAL_FRAMES], [1, 0], clamp);

export const Music: React.FC = () => (
  <>
    <Sequence from={0} durationInFrames={TRACK_FRAMES}>
      <Audio
        src={staticFile(SRC)}
        volume={(f) => master(f) * interpolate(f, [SECOND_START, TRACK_FRAMES], [1, 0], clamp)}
      />
    </Sequence>
    <Sequence from={SECOND_START} durationInFrames={TOTAL_FRAMES - SECOND_START}>
      <Audio
        src={staticFile(SRC)}
        volume={(f) => master(f + SECOND_START) * interpolate(f, [0, CROSSFADE], [0, 1], clamp)}
      />
    </Sequence>
  </>
);
