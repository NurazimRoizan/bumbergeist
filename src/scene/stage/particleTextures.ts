import { CanvasTexture, SRGBColorSpace } from 'three';

/**
 * Small procedural sprites for the ambient particles (no downloaded images). Each is drawn in white on a transparent
 * background and tinted per instance, so the scene config stays the single source of color.
 * One texture per kind, created when a particle layer mounts and disposed by the caller when it unmounts.
 */
export type SpriteKind = 'glow' | 'bubble' | 'sparkle';

const SIZE = 128;
const C = SIZE / 2;

type Ctx = CanvasRenderingContext2D;

/** A soft round glow: bright in the middle, fading smoothly to nothing (fireflies, wisps). */
const drawGlow = (ctx: Ctx): void => {
  const g = ctx.createRadialGradient(C, C, 0, C, C, C);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.7)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.2)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
};

/** A soap bubble: a faint body, a bright thin rim and two glossy highlights. The tint turns it pastel-rainbow. */
const drawBubble = (ctx: Ctx): void => {
  const r = C - 4;
  const body = ctx.createRadialGradient(C, C, 0, C, C, r);
  body.addColorStop(0, 'rgba(255,255,255,0.10)');
  body.addColorStop(0.7, 'rgba(255,255,255,0.22)');
  body.addColorStop(0.9, 'rgba(255,255,255,0.7)');
  body.addColorStop(0.97, 'rgba(255,255,255,0.95)');
  body.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(C, C, r, 0, Math.PI * 2);
  ctx.fill();
  // Big highlight, upper left.
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.ellipse(C - r * 0.42, C - r * 0.45, r * 0.2, r * 0.11, -Math.PI / 4, 0, Math.PI * 2);
  ctx.fill();
  // Small highlight, lower right.
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.arc(C + r * 0.45, C + r * 0.42, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
};

/** A four-point glint with a soft center, like sunlight catching the water. */
const drawSparkle = (ctx: Ctx): void => {
  const long = C - 2;
  const waist = 7;
  ctx.fillStyle = 'rgba(255,255,255,1)';
  ctx.beginPath();
  ctx.moveTo(C, C - long);
  ctx.lineTo(C + waist, C - waist);
  ctx.lineTo(C + long, C);
  ctx.lineTo(C + waist, C + waist);
  ctx.lineTo(C, C + long);
  ctx.lineTo(C - waist, C + waist);
  ctx.lineTo(C - long, C);
  ctx.lineTo(C - waist, C - waist);
  ctx.closePath();
  ctx.fill();
  const g = ctx.createRadialGradient(C, C, 0, C, C, 26);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
};

const DRAW: Readonly<Record<SpriteKind, (ctx: Ctx) => void>> = { glow: drawGlow, bubble: drawBubble, sparkle: drawSparkle };

/** Draws a new sprite texture. The caller owns it and must call `dispose()`. */
export const createSpriteTexture = (kind: SpriteKind): CanvasTexture => {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) DRAW[kind](ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};
