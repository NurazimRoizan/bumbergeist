import { Audio, Sequence, staticFile } from 'remotion';
import { SFX_CUES } from './sfxCues';
import { TOTAL_FRAMES } from './timeline';

/** Overall level for every effect, 0 to 1. The music level is in Music.tsx. */
const SFX_LEVEL = 1;
/** A cue never plays longer than this (the longest of the game's cues is about 1.3 s). */
const MAX_FRAMES = 90;

/** The game's own sound effects, played at the moments the pictures hit. The WAV files come from `npm run sfx`. */
export const Sfx: React.FC = () => (
  <>
    {SFX_CUES.filter((c) => c.at >= 0 && c.at < TOTAL_FRAMES).map((c, i) => (
      <Sequence key={i} from={c.at} durationInFrames={MAX_FRAMES} layout="none">
        <Audio src={staticFile(`sfx/${c.cue}.wav`)} volume={c.volume * SFX_LEVEL} playbackRate={c.rate ?? 1} />
      </Sequence>
    ))}
  </>
);
