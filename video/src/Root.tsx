import { Composition } from 'remotion';
import { Demo } from './Demo';
import { BonusScene } from './scenes/BonusScene';
import { Thumbnail } from './scenes/Thumbnail';
import { DevCover, GALLERY_H, GALLERY_W, GalleryCover, GalleryShot } from './scenes/Gallery';
import { EndScene } from './scenes/EndScene';
import { FamousScene } from './scenes/FamousScene';
import { HookScene } from './scenes/HookScene';
import { IntroScene } from './scenes/IntroScene';
import { IdeaScene } from './scenes/IdeaScene';
import { ModernScene } from './scenes/ModernScene';
import { KiroScene } from './scenes/KiroScene';
import { MatchScene } from './scenes/MatchScene';
import { FPS, HEIGHT, SCENES, TOTAL_FRAMES, WIDTH } from './timeline';

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Demo" component={Demo} durationInFrames={TOTAL_FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} />
    <Composition id="MatchScene" component={MatchScene} durationInFrames={SCENES.match} fps={FPS} width={WIDTH} height={HEIGHT} />
    <Composition id="HookScene" component={HookScene} durationInFrames={SCENES.hook} fps={FPS} width={WIDTH} height={HEIGHT} />
    <Composition id="IdeaScene" component={IdeaScene} durationInFrames={SCENES.idea} fps={FPS} width={WIDTH} height={HEIGHT} />
    <Composition id="ModernScene" component={ModernScene} durationInFrames={SCENES.modern} fps={FPS} width={WIDTH} height={HEIGHT} />
    <Composition id="FamousScene" component={FamousScene} durationInFrames={SCENES.famous} fps={FPS} width={WIDTH} height={HEIGHT} />
    <Composition id="KiroScene" component={KiroScene} durationInFrames={SCENES.kiro} fps={FPS} width={WIDTH} height={HEIGHT} />
    <Composition id="BonusScene" component={BonusScene} durationInFrames={SCENES.bonus} fps={FPS} width={WIDTH} height={HEIGHT} />
    <Composition id="Thumbnail" component={Thumbnail} durationInFrames={1} fps={FPS} width={1280} height={720} />
    <Composition id="GalleryCover" component={GalleryCover} durationInFrames={1} fps={FPS} width={GALLERY_W} height={GALLERY_H} />
    <Composition id="GalleryShot" component={GalleryShot} durationInFrames={1} fps={FPS} width={GALLERY_W} height={GALLERY_H} defaultProps={{ src: 'gallery/match.png', caption: '', ratio: 16 / 9 }} />
    <Composition id="DevCover" component={DevCover} durationInFrames={1} fps={FPS} width={2000} height={840} />
    <Composition id="EndScene" component={EndScene} durationInFrames={SCENES.end} fps={FPS} width={WIDTH} height={HEIGHT} />
    <Composition id="IntroScene" component={IntroScene} durationInFrames={SCENES.intro} fps={FPS} width={WIDTH} height={HEIGHT} />
  </>
);
