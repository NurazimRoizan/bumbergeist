import { AbsoluteFill, Series } from 'remotion';
import { EndScene } from './scenes/EndScene';
import { FamousScene } from './scenes/FamousScene';
import { HookScene } from './scenes/HookScene';
import { IntroScene } from './scenes/IntroScene';
import { IdeaScene } from './scenes/IdeaScene';
import { ModernScene } from './scenes/ModernScene';
import { KiroScene } from './scenes/KiroScene';
import { Music } from './Music';
import { Sfx } from './Sfx';
import { MatchScene } from './scenes/MatchScene';
import { BonusScene } from './scenes/BonusScene';
import { SCENES } from './timeline';

/** The whole video. All scenes are built. */
export const Demo: React.FC = () => (
  <AbsoluteFill>
    <Music />
    <Sfx />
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
        <BonusScene />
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
