// The arena preview for the owner's approval (darwin-1961 task 4.2). Served by Vite and photographed by
// scripts/darwin-preview.mjs; not part of the app.
import { assemblePreset, createGame, step } from '../../src/core/darwin';
import { ARENA_COLORS } from '../../src/ui/darwin/arena/arenaColors';
import { drawArena } from '../../src/ui/darwin/arena/draw';
import { drawGlyph } from '../../src/ui/darwin/arena/glyphs';
import { computeLayout } from '../../src/ui/darwin/arena/layout';
import type { ArenaView } from '../../src/ui/darwin/arena/view';
import { viewOfGame } from '../../src/ui/darwin/arena/view';
import { BATH_LIGHT, SPOOKY_DARK } from '../../src/ui/theme/palettes';
import { THEMES } from '../../src/ui/theme/themes';
import type { ThemeId } from '../../src/ui/theme/themes';

const SCALE = 2;
const WIDTH = 1100;

const canvas = (width: number, height: number, background: string): { element: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
  const element = document.createElement('canvas');
  element.width = width * SCALE;
  element.height = height * SCALE;
  element.style.width = `${width}px`;
  element.style.height = `${height}px`;
  element.style.background = background;
  const ctx = element.getContext('2d');
  if (ctx === null) throw new Error('no 2d context');
  ctx.scale(SCALE, SCALE);
  return { element, ctx };
};

const species = (['replicator', 'hunter'] as const).map((id) => {
  const result = assemblePreset(id);
  if (!result.ok) throw new Error(id);
  return result.species;
});

const section = (themeId: ThemeId): HTMLElement => {
  const theme = THEMES[themeId];
  const palette = themeId === 'spooky-dark' ? SPOOKY_DARK : BATH_LIGHT;
  const colors = ARENA_COLORS[themeId];
  const root = document.createElement('section');
  root.className = 'theme';
  root.style.background = palette.canvas;
  root.style.color = palette.ink;
  const names = `${theme.species.PLAYER.name} (species 1) and ${theme.species.ENEMY.name} (species 2)`;
  root.innerHTML = `<h1>${theme.label}</h1><p>${names}. Each species also has its own small mark (dots, stripes) and the shell mark on protected cells.</p><h2>The heads, large</h2>`;

  // The four heads large, on a free tile, plus the two extra slots.
  const heads = canvas(WIDTH, 120, colors.background);
  heads.ctx.fillStyle = colors.background;
  colors.species.forEach((style, index) => {
    const x = 20 + index * 130;
    heads.ctx.fillStyle = colors.tile;
    heads.ctx.beginPath();
    heads.ctx.roundRect(x, 10, 100, 100, 22);
    heads.ctx.fill();
    drawGlyph(heads.ctx, style.glyph, style, x + 50, 60, 92);
  });
  // The same heads at the real tile size, on their strip colour.
  [28, 20, 14].forEach((size, row) => {
    colors.species.slice(0, 2).forEach((style, index) => {
      const x = 560 + index * 260 + row * 70;
      heads.ctx.fillStyle = style.fill;
      heads.ctx.beginPath();
      heads.ctx.roundRect(x, 30, size, size, size * 0.3);
      heads.ctx.fill();
      drawGlyph(heads.ctx, style.glyph, style, x + size / 2, 30 + size / 2, size * 0.92);
    });
  });
  root.appendChild(heads.element);

  // Strip samples: one individual per slot, 10 cells each, the first 4 protected, at 28 px.
  const h2 = document.createElement('h2');
  h2.textContent = 'Strips at 28 px: head, shells on protected cells, the species mark; the bright ring is the cell running now';
  root.appendChild(h2);
  const sampleLayout = computeLayout({ cells: 40, width: WIDTH, maxTile: 28 });
  const protectedCells = new Uint8Array(40);
  for (const origin of [0, 10, 20, 30]) for (let i = 0; i < 4; i += 1) protectedCells[origin + i] = 1;
  const corpses = new Uint8Array(40);
  const sample: ArenaView = {
    size: 40,
    blocks: [0, 1, 2, 3].map((slot) => ({ id: slot, slot, origin: slot * 10 + (slot === 3 ? 1 : 0), size: slot === 3 ? 8 : 9 })),
    protectedCells,
    corpses,
    pc: 3,
    controlId: 0,
  };
  for (const cell of [39]) corpses[cell] = 1;
  const strips = canvas(sampleLayout.width + 16, sampleLayout.height + 16, colors.background);
  strips.ctx.translate(8, 8);
  drawArena(strips.ctx, sampleLayout, sample, colors, { cursor: 25 });
  root.appendChild(strips.element);

  // A real game: Replicator against Adaptive Hunter, seed 4, after 3,000 instructions, 1,000 cells.
  const h2b = document.createElement('h2');
  h2b.textContent = 'A real game (Replicator against Adaptive Hunter, 1,000 cells, after 3,000 instructions; faded tiles hold dead code)';
  root.appendChild(h2b);
  const game = createGame({ species, arenaSize: 1000, protectedLimit: 20, timeLimit: 100_000, loopLimit: 2000, seed: 4 });
  step(game, 3000);
  const layout = computeLayout({ cells: 1000, width: WIDTH });
  const arena = canvas(layout.width + 16, layout.height + 16, colors.background);
  arena.ctx.translate(8, 8);
  drawArena(arena.ctx, layout, viewOfGame(game), colors);
  root.appendChild(arena.element);

  // The original size, 10,000 cells.
  const h2c = document.createElement('h2');
  h2c.textContent = 'The original size, 10,000 cells (small tiles: heads become dots, no species marks)';
  root.appendChild(h2c);
  const bigSpecies = (['replicator', 'hunter'] as const).map((id) => {
    const result = assemblePreset(id, 20, 10000);
    if (!result.ok) throw new Error(id);
    return result.species;
  });
  const big = createGame({ species: bigSpecies, arenaSize: 10000, protectedLimit: 20, timeLimit: 2_000_000, loopLimit: 2000, seed: 4 });
  step(big, 20000);
  const bigLayout = computeLayout({ cells: 10000, width: WIDTH, maxHeight: 700 });
  const bigArena = canvas(bigLayout.width + 16, bigLayout.height + 16, colors.background);
  bigArena.ctx.translate(8, 8);
  drawArena(bigArena.ctx, bigLayout, viewOfGame(big), colors);
  root.appendChild(bigArena.element);
  return root;
};

const root = document.getElementById('root');
if (root !== null) {
  root.appendChild(section('spooky-dark'));
  root.appendChild(section('bath-light'));
}
(window as unknown as { previewDone: boolean }).previewDone = true;
