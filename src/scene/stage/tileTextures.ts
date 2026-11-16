import { CanvasTexture, SRGBColorSpace } from 'three';
import type { TileTextureKind } from './sceneConfig';

/**
 * Small procedural textures for the floor tiles (no downloaded images). Each is drawn in light grays on white and is
 * MULTIPLIED by the tile's palette color, so the palette stays the single source of color and the pattern only adds
 * shading. One texture per kind, generated on first use, shared by all 64 tiles and disposed by `disposeTileTextures`.
 */
const SIZE = 256;

const cache = new Map<TileTextureKind, CanvasTexture>();

type Ctx = CanvasRenderingContext2D;

const gray = (value: number, alpha = 1): string => `rgba(${value},${value},${value},${alpha})`;

/** Soft wooden planks: three horizontal boards with grain lines and a dark seam between them. */
const drawPlanks = (ctx: Ctx): void => {
  ctx.fillStyle = gray(255);
  ctx.fillRect(0, 0, SIZE, SIZE);
  const boardH = SIZE / 3;
  for (let b = 0; b < 3; b += 1) {
    const y0 = b * boardH;
    ctx.fillStyle = gray(b % 2 === 0 ? 250 : 238);
    ctx.fillRect(0, y0, SIZE, boardH);
    for (let g = 0; g < 7; g += 1) {
      const y = y0 + 8 + ((g * 37 + b * 13) % (boardH - 16));
      ctx.strokeStyle = gray(205, 0.55);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(SIZE * 0.3, y - 3, SIZE * 0.6, y + 3, SIZE, y - 1);
      ctx.stroke();
    }
    ctx.fillStyle = gray(150, 0.75);
    ctx.fillRect(0, y0, SIZE, 3);
  }
};

/** A quilted rug: soft diamonds with stitched seams. */
const drawQuilt = (ctx: Ctx): void => {
  ctx.fillStyle = gray(250);
  ctx.fillRect(0, 0, SIZE, SIZE);
  const half = SIZE / 2;
  ctx.strokeStyle = gray(170, 0.9);
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 7]);
  for (let i = -1; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * half, 0);
    ctx.lineTo(i * half + SIZE, SIZE);
    ctx.moveTo(i * half + SIZE, 0);
    ctx.lineTo(i * half, SIZE);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // a little puff highlight in the middle of each diamond
  const glow = ctx.createRadialGradient(half, half, 4, half, half, half * 0.7);
  glow.addColorStop(0, gray(255, 0.9));
  glow.addColorStop(1, gray(255, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SIZE, SIZE);
};

/** Glossy bath tile: a bevelled edge (lit top-left, shaded bottom-right) and a soft shine in the corner. */
const drawBath = (ctx: Ctx): void => {
  ctx.fillStyle = gray(255);
  ctx.fillRect(0, 0, SIZE, SIZE);
  const edge = 14;
  ctx.fillStyle = gray(200, 0.85);
  ctx.fillRect(0, SIZE - edge, SIZE, edge);
  ctx.fillRect(SIZE - edge, 0, edge, SIZE);
  ctx.fillStyle = gray(255, 1);
  ctx.fillRect(0, 0, SIZE, edge * 0.6);
  ctx.fillRect(0, 0, edge * 0.6, SIZE);
  const shine = ctx.createLinearGradient(0, 0, SIZE * 0.7, SIZE * 0.7);
  shine.addColorStop(0, gray(255, 0.9));
  shine.addColorStop(0.5, gray(235, 0.0));
  ctx.fillStyle = shine;
  ctx.fillRect(edge, edge, SIZE - edge * 2, SIZE - edge * 2);
};

const DRAW: Record<TileTextureKind, (ctx: Ctx) => void> = {
  planks: drawPlanks,
  quilt: drawQuilt,
  bath: drawBath,
};

/** The shared tile texture for a kind, created on first use. Needs a browser (a 2D canvas). */
export const getTileTexture = (kind: TileTextureKind): CanvasTexture => {
  const existing = cache.get(kind);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  DRAW[kind](ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  cache.set(kind, texture);
  return texture;
};

/** Frees every generated texture (call when the board unmounts). Later calls to `getTileTexture` regenerate. */
export const disposeTileTextures = (): void => {
  cache.forEach((texture) => texture.dispose());
  cache.clear();
};
