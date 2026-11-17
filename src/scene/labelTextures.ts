import { CanvasTexture, SRGBColorSpace } from 'three';
import type { ThemeId } from '../ui/theme/themes';
import { BADGE_HEIGHT_PX, BADGE_WIDTH_PX, getBadgeTexture } from './badgeTextures';
import type { OverlayLabel } from './effects';
import { cueStyleOf, labelStyleOf } from './stage/cueStyle';
import type { HammerKind, RingShape } from './stage/sceneConfig';

/**
 * Art for the short-lived effect sprites (themed-scene-fx design section 6): the floating labels, the flying hammer and
 * the ring. Everything is drawn with the 2D canvas API (placeholder art, see docs/assets-required.md) and cached per
 * `(sceneThemeId, name)`. Callers pass the scene's own (lagging) theme id, so the effect art changes together with the
 * creatures, never before them. Colors come from the cue style in the scene config, not from the live UI palette,
 * because the UI theme may already be the other one while the scene catches up.
 */
const WIDTH = BADGE_WIDTH_PX;
const HEIGHT = BADGE_HEIGHT_PX;

/** Cache key of a label texture: one per scene theme and label. */
export const labelKey = (themeId: ThemeId, label: OverlayLabel): string => `${themeId}:${label}`;
/** Cache keys of the hammer and ring textures. */
export const hammerKey = (themeId: ThemeId): string => `${themeId}:HAMMER`;
export const ringKey = (themeId: ThemeId): string => `${themeId}:RING`;

/** Glyph size for a label: short symbols are drawn big, longer words smaller so they fit the pill. */
export const labelFontPx = (text: string): number => {
  if (text.length <= 1) return 92;
  if (text.length <= 3) return 56;
  if (text.length <= 5) return 62;
  return 46;
};

const cache = new Map<string, CanvasTexture>();

const make = (width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  draw(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

const cached = (key: string, build: () => CanvasTexture): CanvasTexture => {
  const existing = cache.get(key);
  if (existing) return existing;
  const texture = build();
  cache.set(key, texture);
  return texture;
};

const drawLabel = (ctx: CanvasRenderingContext2D, label: OverlayLabel, themeId: ThemeId): void => {
  const { text, fill, stroke } = labelStyleOf(themeId, label);
  ctx.beginPath();
  ctx.roundRect(10, 10, WIDTH - 20, HEIGHT - 20, (HEIGHT - 20) / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.font = `900 ${labelFontPx(text)}px system-ui, sans-serif`;
  ctx.fillStyle = stroke;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, WIDTH / 2, HEIGHT / 2 + 4);
  if (label === 'LOCK_LOST') {
    // The "!" with a line through it: the spotted target is no longer spotted.
    ctx.beginPath();
    ctx.moveTo(40, 100);
    ctx.lineTo(WIDTH - 40, 28);
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
};

/**
 * The art of one floating label. `ZZZ` and `SHELL` are the head badges (drawn by themed-critters), so they reuse them;
 * the others are drawn here from the theme's cue style.
 */
export const getLabelTexture = (themeId: ThemeId, label: OverlayLabel): CanvasTexture => {
  if (label === 'ZZZ') return getBadgeTexture('SLEEPING', themeId);
  if (label === 'SHELL') return getBadgeTexture('SHIELDED', themeId);
  return cached(labelKey(themeId, label), () => make(WIDTH, HEIGHT, (ctx) => drawLabel(ctx, label, themeId)));
};

const HAMMER_PX = 128;

/** A candy mallet: a round swirled head on a striped handle. */
const drawCandyMallet = (ctx: CanvasRenderingContext2D): void => {
  ctx.lineJoin = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#15112B';
  ctx.beginPath();
  ctx.roundRect(56, 62, 16, 58, 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#B79BFF';
  for (let y = 66; y < 120; y += 16) ctx.fillRect(50, y, 28, 8);
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(56, 62, 16, 58, 8);
  ctx.stroke();
  // Head: a fat, round-ended barrel with violet swirls.
  ctx.beginPath();
  ctx.roundRect(18, 14, 92, 50, 22);
  ctx.fillStyle = '#FF8A1F';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = '#B79BFF';
  ctx.lineWidth = 11;
  for (let x = -10; x < 130; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 70);
    ctx.lineTo(x + 40, 8);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(18, 14, 92, 50, 22);
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#15112B';
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(40, 28, 11, 6, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fill();
};

/** A squeaky toy hammer: a chunky yellow rubber head with a squeak hole on a coral handle. */
const drawSqueakyHammer = (ctx: CanvasRenderingContext2D): void => {
  ctx.lineJoin = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#1F2A44';
  ctx.beginPath();
  ctx.roundRect(54, 62, 20, 58, 10);
  ctx.fillStyle = '#FF6B57';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(60, 74, 8, 30, 4);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(14, 12, 100, 54, 20);
  ctx.fillStyle = '#FFD43B';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(92, 39, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#1F2A44';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(38, 27, 12, 6, -0.3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fill();
};

const HAMMER_DRAW: Readonly<Record<HammerKind, (ctx: CanvasRenderingContext2D) => void>> = {
  candyMallet: drawCandyMallet,
  squeakyHammer: drawSqueakyHammer,
};

/** The flying hammer of the theme (the effect runner spins the sprite). */
export const getHammerTexture = (themeId: ThemeId): CanvasTexture =>
  cached(hammerKey(themeId), () =>
    make(HAMMER_PX, HAMMER_PX, (ctx) => {
      // Drawn upright, then turned so the head is up and to the right, like the hammer emoji it replaces.
      ctx.translate(HAMMER_PX / 2, HAMMER_PX / 2);
      ctx.rotate(Math.PI / 5);
      ctx.translate(-HAMMER_PX / 2, -HAMMER_PX / 2);
      HAMMER_DRAW[cueStyleOf(themeId).hammer](ctx);
    }),
  );

const RING_PX = 256;
const C = RING_PX / 2;

/** A glowing lantern ring: a soft band, brightest along its middle. White; the ring material's color tints it. */
const drawLanternRing = (ctx: CanvasRenderingContext2D, inner: number): void => {
  const g = ctx.createRadialGradient(C, C, C * inner, C, C, C);
  g.addColorStop(0, 'rgba(255,255,255,0.2)');
  g.addColorStop(0.45, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0.1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, RING_PX, RING_PX);
};

/** A sonar bubble ring: a thin bright rim with a faint film inside it and two glossy highlights. */
const drawBubbleRing = (ctx: CanvasRenderingContext2D, inner: number): void => {
  const mid = (1 + inner) / 2;
  const g = ctx.createRadialGradient(C, C, C * inner, C, C, C);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.2)');
  g.addColorStop(0.8, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0.95)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, RING_PX, RING_PX);
  ctx.fillStyle = 'rgba(255,255,255,1)';
  ctx.beginPath();
  ctx.ellipse(C - C * mid * 0.62, C - C * mid * 0.62, 20, 8, -Math.PI / 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(C + C * mid * 0.6, C + C * mid * 0.6, 6, 0, Math.PI * 2);
  ctx.fill();
};

const RING_DRAW: Readonly<Record<RingShape, (ctx: CanvasRenderingContext2D, inner: number) => void>> = {
  ring: drawLanternRing,
  bubble: drawBubbleRing,
};

/**
 * The ring's texture. The ring mesh is a flat annulus whose UVs map the whole disc of its OUTER radius onto the texture,
 * so the inner hole sits at `innerRadius / outerRadius` of the way out.
 */
export const getRingTexture = (themeId: ThemeId): CanvasTexture =>
  cached(ringKey(themeId), () =>
    make(RING_PX, RING_PX, (ctx) => {
      const { ring } = cueStyleOf(themeId);
      RING_DRAW[ring.shape](ctx, ring.innerRadius / ring.outerRadius);
    }),
  );
