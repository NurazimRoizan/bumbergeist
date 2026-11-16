import { CanvasTexture, SRGBColorSpace } from 'three';
import { useThemeStore } from '../store/themeStore';
import type { Badge } from '../store/viewModel';
import { COLORS } from '../ui/tokens';
import type { ThemeId } from '../ui/theme/themes';
import type { OverlayLabel } from './effects';

/**
 * Placeholder badge art drawn with the 2D canvas API (no network, no DOM
 * overlay). Replace with the real badge assets listed in docs/assets-required.md.
 * Textures are created lazily in the browser and cached per badge type and theme (the art uses
 * theme colors, so a theme switch must not reuse the other theme's textures).
 */
const WIDTH = 256;
const HEIGHT = 128;
const cache = new Map<string, CanvasTexture>();
const themeKey = (name: string, themeId: ThemeId = useThemeStore.getState().themeId): string => `${themeId}:${name}`;

const drawPill = (ctx: CanvasRenderingContext2D, fill: string): void => {
  ctx.beginPath();
  ctx.roundRect(10, 10, WIDTH - 20, HEIGHT - 20, (HEIGHT - 20) / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.strokeStyle = COLORS.ink;
  ctx.stroke();
};

const drawText = (ctx: CanvasRenderingContext2D, text: string, color: string, font: string): void => {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, WIDTH / 2, HEIGHT / 2 + 4);
};

const drawShield = (ctx: CanvasRenderingContext2D): void => {
  const cx = WIDTH / 2;
  ctx.beginPath();
  ctx.moveTo(cx, 24);
  ctx.lineTo(cx + 34, 38);
  ctx.lineTo(cx + 34, 68);
  ctx.quadraticCurveTo(cx + 30, 98, cx, 106);
  ctx.quadraticCurveTo(cx - 30, 98, cx - 34, 68);
  ctx.lineTo(cx - 34, 38);
  ctx.closePath();
  ctx.fillStyle = COLORS.surface;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = COLORS.ink;
  ctx.stroke();
  // check mark
  ctx.beginPath();
  ctx.moveTo(cx - 14, 66);
  ctx.lineTo(cx - 3, 78);
  ctx.lineTo(cx + 16, 52);
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
};

const draw = (badge: Badge): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');

  if (badge === 'LOCKED') {
    drawPill(ctx, COLORS.lock);
    drawText(ctx, '!', COLORS.surface, '900 92px system-ui, sans-serif');
  } else if (badge === 'SHIELDED') {
    drawPill(ctx, COLORS.peek);
    drawShield(ctx);
  } else {
    drawPill(ctx, COLORS.surface);
    drawText(ctx, 'Zzz', COLORS.ink, 'italic 900 64px system-ui, sans-serif');
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

export const getBadgeTexture = (badge: Badge): CanvasTexture => {
  const key = themeKey(badge);
  const existing = cache.get(key);
  if (existing) return existing;
  const texture = draw(badge);
  cache.set(key, texture);
  return texture;
};

/** Width / height of the badge art, for sizing the sprite. */
export const BADGE_ASPECT = WIDTH / HEIGHT;

const labelCache = new Map<string, CanvasTexture>();

const drawLabel = (label: OverlayLabel): CanvasTexture => {
  if (label === 'ZZZ') return getBadgeTexture('SLEEPING');
  if (label === 'SHELL') return getBadgeTexture('SHIELDED');

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');

  if (label === 'BONK') {
    drawPill(ctx, COLORS.peek);
    drawText(ctx, 'BONK!', COLORS.ink, '900 62px system-ui, sans-serif');
  } else if (label === 'TOO_FAR') {
    drawPill(ctx, COLORS.surface);
    drawText(ctx, 'TOO FAR', COLORS.ink, '900 46px system-ui, sans-serif');
  } else if (label === 'MISS') {
    drawPill(ctx, COLORS.surface);
    drawText(ctx, '?', COLORS.ink, '900 92px system-ui, sans-serif');
  } else {
    // LOCK_LOST: the magenta "!" with a line through it
    drawPill(ctx, COLORS.lock);
    drawText(ctx, '!', COLORS.surface, '900 92px system-ui, sans-serif');
    ctx.beginPath();
    ctx.moveTo(40, 100);
    ctx.lineTo(WIDTH - 40, 28);
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.strokeStyle = COLORS.ink;
    ctx.stroke();
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

let hammerTexture: CanvasTexture | null = null;

/** The flying hammer: the hammer emoji drawn on a transparent canvas (placeholder art). */
export const getHammerTexture = (): CanvasTexture => {
  if (hammerTexture) return hammerTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  ctx.font = '96px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('\u{1F528}', 64, 70);
  hammerTexture = new CanvasTexture(canvas);
  hammerTexture.colorSpace = SRGBColorSpace;
  return hammerTexture;
};

/** Art for the short-lived effect sprites (BONK!, ?, floating Zzz, shell, lock lost). */
export const getLabelTexture = (label: OverlayLabel, themeId?: ThemeId): CanvasTexture => {
  const key = themeKey(label, themeId);
  const existing = labelCache.get(key);
  if (existing) return existing;
  const texture = drawLabel(label);
  labelCache.set(key, texture);
  return texture;
};
