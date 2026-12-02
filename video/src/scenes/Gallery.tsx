import { AbsoluteFill, Img, staticFile } from 'remotion';
import { GAME_NAME } from '../config';
import { FONT, SPOOKY as C } from '../theme';

/** Devpost's image gallery likes 3:2. */
export const GALLERY_W = 1800;
export const GALLERY_H = 1200;

const BLUE = '#9ED8F5';
const ORANGE = '#FF8A1F';
const CELLS = 30;
const SIZE = 42;
const GAP = 10;

const owner = (i: number): string => {
  if (i < 11) return BLUE;
  if (i > 19) return ORANGE;
  return [BLUE, ORANGE, C.tile, BLUE, C.tile, ORANGE, ORANGE, BLUE, C.tile][i - 11] ?? C.tile;
};

/** The cover and thumbnail: the name, one line, and a battle strip. */
export const GalleryCover: React.FC = () => (
  <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 28 }}>
      <div style={{ fontSize: 120, fontWeight: 700, color: C.peek, textShadow: `0 6px 0 ${C.lock}` }}>1961</div>
      <div style={{ fontSize: 250, fontWeight: 700, lineHeight: 1, color: C.ink }}>{GAME_NAME}</div>
      <div style={{ fontSize: 86, fontWeight: 600, color: C.go }}>A game where your program plays.</div>
      <div style={{ display: 'flex', gap: GAP, marginTop: 50 }}>
        {Array.from({ length: CELLS }, (_, i) => (
          <div key={i} style={{ width: SIZE, height: SIZE, borderRadius: 10, background: owner(i) }} />
        ))}
      </div>
    </div>
  </AbsoluteFill>
);

export type GalleryShotProps = {
  /** A file in video/public, such as "gallery/match.png". */
  src: string;
  caption: string;
  /** Width over height of the picture, such as 16/9. */
  ratio: number;
};

const BOX_W = 1640;
const BOX_H = 900;

/** One picture in a rounded frame with a caption under it. */
export const GalleryShot: React.FC<GalleryShotProps> = ({ src, caption, ratio }) => {
  const width = Math.min(BOX_W, BOX_H * ratio);
  const height = width / ratio;
  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, alignItems: 'center', overflow: 'hidden' }}>
      <div style={{ marginTop: 70, width, height, borderRadius: 28, overflow: 'hidden', border: `6px solid ${C.peek}`, boxSizing: 'content-box', background: '#000' }}>
        <Img src={staticFile(src)} style={{ width, height, objectFit: 'cover', display: 'block' }} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: GALLERY_H - 70 - height - 12 - 20, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 78, fontWeight: 700, textAlign: 'center', padding: '0 60px' }}>
        {caption}
      </div>
    </AbsoluteFill>
  );
};

/** The dev.to cover: wide (about 2.4:1) so the site does not crop it. 2000x840. */
export const DevCover: React.FC = () => (
  <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, color: C.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
      <div style={{ fontSize: 96, fontWeight: 700, color: C.peek, textShadow: `0 5px 0 ${C.lock}` }}>1961</div>
      <div style={{ fontSize: 210, fontWeight: 700, lineHeight: 1 }}>{GAME_NAME}</div>
      <div style={{ fontSize: 70, fontWeight: 600, color: C.go }}>A game where your program plays.</div>
      <div style={{ display: 'flex', gap: GAP, marginTop: 30 }}>
        {Array.from({ length: CELLS }, (_, i) => (
          <div key={i} style={{ width: 40, height: 40, borderRadius: 10, background: owner(i) }} />
        ))}
      </div>
    </div>
  </AbsoluteFill>
);