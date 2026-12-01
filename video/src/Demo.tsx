import { AbsoluteFill, Series } from 'remotion';
import { EndScene } from './scenes/EndScene';
import { FamousScene } from './scenes/FamousScene';
import { HookScene } from './scenes/HookScene';
import { IntroScene } from './scenes/IntroScene';
import { IdeaScene } from './scenes/IdeaScene';
import { ModernScene } from './scenes/ModernScene';
import { KiroScene } from './scenes/KiroScene';
import { MatchScene } from './scenes/MatchScene';
import { Placeholder } from './scenes/Placeholder';
import { SCENES } from './timeline';

/** The whole video. Only the live match is built so far; the other slots hold their length and title. */
export const Demo: React.FC = () => (
  <AbsoluteFill>
    <Series>
      <Series.Sequence durationInFrames={SCENES.intro}>
        <IntroScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.hook}>
        <HookScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.idea}>
        <IdeaScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.match}>
        <MatchScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.famous}>
        <FamousScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.modern}>
        <ModernScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.bonus}>
        <Placeholder title="Bonus: campaign" line="Screen recording goes here." />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.kiro}>
        <KiroScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.end}>
        <EndScene />
      </Series.Sequence>
    </Series>
  </AbsoluteFill>
);
