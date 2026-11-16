import { CanvasTexture, SRGBColorSpace } from 'three';
import { useThemeStore } from '../store/themeStore';
import type { Badge } from '../store/viewModel';
import { COLORS } from '../ui/tokens';
import { critterLook } from './critters/critterLook';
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

/** The cache key of a head badge texture: one per theme and badge, so a theme switch never redraws. */
export const badgeKey = (themeId: ThemeId, badge: Badge): string => `${themeId}:${badge}`;

const CX = WIDTH / 2;
const CY = HEIGHT / 2;

const burst = (ctx: CanvasRenderingContext2D, outer: number, inner: number, points: number): void => {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = CX + Math.cos(angle) * radius;
    const y = CY + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
};

const circle = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
};

/** Dark: a glowing eye-burst with a "!". */
const drawLockedNight = (ctx: CanvasRenderingContext2D): void => {
  ctx.save();
  ctx.shadowColor = COLORS.lock;
  ctx.shadowBlur = 22;
  burst(ctx, 60, 42, 12);
  ctx.fillStyle = COLORS.lock;
  ctx.fill();
  ctx.restore();
  burst(ctx, 60, 42, 12);
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLORS.ink;
  ctx.stroke();
  drawText(ctx, '!', COLORS.surface, '900 70px system-ui, sans-serif');
};

/** Dark: a shield with a crescent moon on it. */
const drawShieldedNight = (ctx: CanvasRenderingContext2D): void => {
  ctx.beginPath();
  ctx.moveTo(CX, 12);
  ctx.lineTo(CX + 44, 28);
  ctx.lineTo(CX + 44, 66);
  ctx.quadraticCurveTo(CX + 38, 102, CX, 116);
  ctx.quadraticCurveTo(CX - 38, 102, CX - 44, 66);
  ctx.lineTo(CX - 44, 28);
  ctx.closePath();
  ctx.save();
  ctx.shadowColor = COLORS.peek;
  ctx.shadowBlur = 16;
  ctx.fillStyle = COLORS.surface;
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLORS.peek;
  ctx.stroke();
  // crescent: a bright disc with a dark disc cut out of it
  circle(ctx, CX, 64, 24);
  ctx.fillStyle = COLORS.peek;
  ctx.fill();
  circle(ctx, CX + 11, 58, 21);
  ctx.fillStyle = COLORS.surface;
  ctx.fill();
};

/** Dark: a sleepy little cloud with "Zzz". */
const drawSleepingNight = (ctx: CanvasRenderingContext2D): void => {
  const lumps: readonly (readonly [number, number, number])[] = [
    [78, 72, 26],
    [112, 52, 32],
    [152, 54, 30],
    [180, 76, 24],
    [128, 82, 30],
  ];
  ctx.lineWidth = 14;
  ctx.strokeStyle = COLORS.ink;
  for (const [x, y, r] of lumps) {
    circle(ctx, x, y, r);
    ctx.stroke();
  }
  ctx.fillStyle = COLORS.surface;
  for (const [x, y, r] of lumps) {
    circle(ctx, x, y, r);
    ctx.fill();
  }
  drawText(ctx, 'Zzz', COLORS.ink, 'italic 900 52px system-ui, sans-serif');
};

/** A round soap bubble with a glossy highlight. */
const bubble = (ctx: CanvasRenderingContext2D, fill: string): void => {
  circle(ctx, CX, CY, 54);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = COLORS.ink;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(CX - 22, CY - 24, 14, 8, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fill();
};

/** Light: a pink bubble with a "!". */
const drawLockedBath = (ctx: CanvasRenderingContext2D): void => {
  bubble(ctx, COLORS.lock);
  drawText(ctx, '!', COLORS.surface, '900 70px system-ui, sans-serif');
};

/** Light: a seashell fan. */
const drawShieldedBath = (ctx: CanvasRenderingContext2D, shell: string): void => {
  const baseY = 106;
  const radius = 72;
  ctx.beginPath();
  ctx.moveTo(CX, baseY);
  ctx.arc(CX, baseY, radius, Math.PI * 1.1, Math.PI * 1.9);
  ctx.closePath();
  ctx.fillStyle = shell;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLORS.ink;
  ctx.stroke();
  ctx.lineWidth = 4;
  for (let i = 1; i < 6; i++) {
    const angle = Math.PI * 1.1 + (i * Math.PI * 0.8) / 6;
    ctx.beginPath();
    ctx.moveTo(CX, baseY);
    ctx.lineTo(CX + Math.cos(angle) * radius, baseY + Math.sin(angle) * radius);
    ctx.stroke();
  }
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(CX - 16, baseY, 32, 8);
};

/** Light: a white bubble with "Zzz". */
const drawSleepingBath = (ctx: CanvasRenderingContext2D): void => {
  bubble(ctx, COLORS.surface);
  drawText(ctx, 'Zzz', COLORS.ink, 'italic 900 50px system-ui, sans-serif');
};

const draw = (badge: Badge, themeId: ThemeId): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');

  const night = themeId === 'spooky-dark';
  if (badge === 'LOCKED') (night ? drawLockedNight : drawLockedBath)(ctx);
  else if (badge === 'SHIELDED') {
    if (night) drawShieldedNight(ctx);
    else drawShieldedBath(ctx, critterLook(themeId).shell);
  } else (night ? drawSleepingNight : drawSleepingBath)(ctx);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

/** The scene passes its own (lagging) theme id so the badge changes with the models, not before them. */
export const getBadgeTexture = (badge: Badge, themeId: ThemeId = useThemeStore.getState().themeId): CanvasTexture => {
  const key = badgeKey(themeId, badge);
  const existing = cache.get(key);
  if (existing) return existing;
  const texture = draw(badge, themeId);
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
