import { describe, expect, it } from 'vitest';
import { assemblePreset, createGame, step } from '../../../core/darwin';
import { AA_LARGE_TEXT_AND_UI, AA_TEXT, contrastRatio } from '../../theme/contrast';
import { THEME_IDS } from '../../theme/themes';
import { ARENA_COLORS } from './arenaColors';
import { GLYPHS } from './glyphs';
import { cellAt, cellRect, computeLayout, layoutOffset, rowLabels } from './layout';
import { buildStrips } from './strips';
import { viewOfGame } from './view';

describe('fitting a box (spec darwin-game-shell 3.1)', () => {
  const boxes = [
    [320, 250],
    [360, 380],
    [740, 210],
    [900, 600],
    [1400, 700],
  ] as const;

  it('fits the whole arena inside the box for every arena size, with the smallest tile at 2 px', () => {
    for (const cells of [100, 400, 1000, 2000, 10000]) {
      for (const [width, height] of boxes) {
        const layout = computeLayout({ cells, width, maxHeight: height, minTile: 2 });
        expect(layout.width, `${cells} cells in ${width}x${height}`).toBeLessThanOrEqual(width);
        expect(layout.height, `${cells} cells in ${width}x${height}`).toBeLessThanOrEqual(height);
        expect(layout.tile).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('centers the layout in the box, and a point in the box maps back to its cell', () => {
    const box = { width: 900, height: 600 };
    const layout = computeLayout({ cells: 1000, width: box.width, maxHeight: box.height, minTile: 2 });
    const at = layoutOffset(box, layout);
    expect(at.x).toBe(Math.floor((box.width - layout.width) / 2));
    expect(at.y).toBe(Math.floor((box.height - layout.height) / 2));
    const rect = cellRect(layout, 123);
    expect(cellAt(layout, at.x + rect.x + rect.w / 2 - at.x, at.y + rect.y + rect.h / 2 - at.y)).toBe(123);
  });

  it('never gives a negative offset when the layout is bigger than the box', () => {
    const layout = computeLayout({ cells: 1000, width: 1000 });
    expect(layoutOffset({ width: 100, height: 100 }, layout)).toEqual({ x: 0, y: 0 });
  });
});

describe('layout', () => {
  it('gives about 40 columns at 1,000 px for 1,000 cells, in rows of a multiple of 10', () => {
    const layout = computeLayout({ cells: 1000, width: 1000 });
    expect(layout.cols % 10).toBe(0);
    expect(layout.cols).toBeGreaterThanOrEqual(30);
    expect(layout.cols).toBeLessThanOrEqual(50);
    expect(layout.tile).toBeGreaterThanOrEqual(12);
    expect(layout.rows).toBe(Math.ceil(1000 / layout.cols));
    expect(layout.width).toBeLessThanOrEqual(1000);
  });

  it('maps every cell to its own rect inside the canvas, and back, for several sizes', () => {
    for (const [cells, width, maxHeight] of [
      [400, 360, undefined],
      [1000, 1000, undefined],
      [2000, 700, 900],
      [10000, 1200, 900],
      [10000, 360, undefined],
    ] as const) {
      const layout = computeLayout({ cells, width, maxHeight });
      const seen = new Set<string>();
      for (let cell = 0; cell < cells; cell += 1) {
        const rect = cellRect(layout, cell);
        expect(rect.x).toBeGreaterThanOrEqual(layout.gutter);
        expect(rect.x + rect.w).toBeLessThanOrEqual(layout.width + 0.001);
        expect(rect.y + rect.h).toBeLessThanOrEqual(layout.height + 0.001);
        seen.add(`${rect.x},${rect.y}`);
        expect(cellAt(layout, rect.x + rect.w / 2, rect.y + rect.h / 2)).toBe(cell);
      }
      expect(seen.size).toBe(cells);
    }
  });

  it('shrinks tiles to fit a height, but never below the minimum (4 px for 10,000 cells)', () => {
    const fit = computeLayout({ cells: 2000, width: 1000, maxHeight: 700 });
    expect(fit.height).toBeLessThanOrEqual(700);
    expect(fit.tile).toBeLessThan(28);
    const big = computeLayout({ cells: 10_000, width: 1200, maxHeight: 900 });
    expect(big.tile).toBeGreaterThanOrEqual(4);
    expect(big.labelEvery).toBe(big.tile < 10 ? 5 : 1);
    const tooTall = computeLayout({ cells: 2000, width: 400, maxHeight: 100 });
    expect(tooTall.tile).toBe(12);
  });

  it('leaves a bigger gap between rows than between tiles, and finds no cell in the gaps or the gutter', () => {
    const layout = computeLayout({ cells: 1000, width: 1000 });
    expect(layout.rowGap).toBeGreaterThan(layout.gap);
    const first = cellRect(layout, 0);
    expect(cellAt(layout, first.x + first.w + layout.gap / 2, first.y + 2)).toBeNull();
    expect(cellAt(layout, first.x + 2, first.y + first.h + layout.rowGap / 2)).toBeNull();
    expect(cellAt(layout, 2, first.y + 2)).toBeNull();
    expect(cellAt(layout, first.x, -5)).toBeNull();
  });

  it('uses most of the width even though rows are a multiple of 10 (920 px gives 30 columns, not 20)', () => {
    for (const width of [920, 700, 1400, 360]) {
      const layout = computeLayout({ cells: 1000, width });
      expect(layout.width, `width ${width}`).toBeGreaterThanOrEqual(width * 0.85);
      expect(layout.width).toBeLessThanOrEqual(width);
    }
    expect(computeLayout({ cells: 1000, width: 920 }).cols).toBe(30);
  });

  it('labels every row with the address of its first cell', () => {
    const layout = computeLayout({ cells: 1000, width: 1000 });
    const labels = rowLabels(layout);
    expect(labels).toHaveLength(layout.rows);
    expect(labels[1].cell).toBe(layout.cols);
  });
});

describe('strips', () => {
  const layout = computeLayout({ cells: 100, width: 400, maxTile: 20 });

  it('keeps a block inside one row as one segment with both caps', () => {
    const segments = buildStrips([{ id: 1, slot: 0, origin: 2, size: 5 }], layout, null);
    expect(segments).toEqual([{ id: 1, slot: 0, row: 0, fromCol: 2, toCol: 6, start: true, end: true, hasControl: false }]);
  });

  it('splits a block across a row break into segments with caps only at its real ends', () => {
    const cols = layout.cols;
    const segments = buildStrips([{ id: 7, slot: 1, origin: cols - 3, size: cols + 6 }], layout, 7);
    expect(segments).toEqual([
      { id: 7, slot: 1, row: 0, fromCol: cols - 3, toCol: cols - 1, start: true, end: false, hasControl: true },
      { id: 7, slot: 1, row: 1, fromCol: 0, toCol: cols - 1, start: false, end: false, hasControl: true },
      { id: 7, slot: 1, row: 2, fromCol: 0, toCol: 2, start: false, end: true, hasControl: true },
    ]);
  });

  it('is built from a real game', () => {
    const species = (['replicator', 'hunter'] as const).map((id) => {
      const result = assemblePreset(id);
      if (!result.ok) throw new Error(id);
      return result.species;
    });
    const game = createGame({ species, arenaSize: 1000, protectedLimit: 20, timeLimit: 100_000, loopLimit: 2000, seed: 4 });
    step(game, 3000);
    const view = viewOfGame(game);
    expect(view.blocks.length).toBe(game.individuals.size);
    const protectedCount = [...view.protectedCells].filter((v) => v === 1).length;
    const expected = [...game.individuals.values()].reduce((sum, ind) => sum + game.species[ind.species - 1].def.protectedOffsets.length, 0);
    expect(protectedCount).toBe(expected);
    expect(view.pc).toBe(game.current === null ? null : game.pc);
    const segments = buildStrips(view.blocks, computeLayout({ cells: 1000, width: 1000 }), view.controlId);
    expect(segments.filter((s) => s.hasControl).length).toBeGreaterThanOrEqual(game.current === null ? 0 : 1);
  });
});

describe('arena colors (WCAG non-text contrast, requirement 7.9)', () => {
  for (const themeId of THEME_IDS) {
    const colors = ARENA_COLORS[themeId];
    it(`${themeId}: strips stand out from free tiles and corpses, and marks from strips`, () => {
      for (const [index, style] of colors.species.entries()) {
        expect(contrastRatio(style.fill, colors.tile), `species ${index + 1} strip vs tile`).toBeGreaterThanOrEqual(AA_LARGE_TEXT_AND_UI);
        expect(contrastRatio(style.fill, colors.corpse), `species ${index + 1} strip vs corpse`).toBeGreaterThanOrEqual(AA_LARGE_TEXT_AND_UI);
        expect(contrastRatio(style.mark, style.fill), `species ${index + 1} marks vs strip`).toBeGreaterThanOrEqual(AA_LARGE_TEXT_AND_UI);
        expect(contrastRatio(style.mark, style.glyphFill), `species ${index + 1} glyph outline vs glyph`).toBeGreaterThanOrEqual(AA_LARGE_TEXT_AND_UI);
      }
      expect(contrastRatio(colors.species[0].fill, colors.species[1].fill), 'the two strips differ in lightness too').toBeGreaterThan(1.15);
    });

    it(`${themeId}: the running-cell ring always shows on a tile and on every strip, and labels are readable`, () => {
      for (const surface of [colors.tile, ...colors.species.map((style) => style.fill)]) {
        const best = Math.max(contrastRatio(colors.pcOuter, surface), contrastRatio(colors.pcInner, surface));
        expect(best, surface).toBeGreaterThanOrEqual(AA_LARGE_TEXT_AND_UI);
      }
      expect(contrastRatio(colors.pcInner, colors.pcOuter)).toBeGreaterThanOrEqual(AA_LARGE_TEXT_AND_UI);
      expect(contrastRatio(colors.label, colors.background)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(colors.corpseMark, colors.corpse)).toBeGreaterThanOrEqual(AA_LARGE_TEXT_AND_UI);
      expect(contrastRatio(colors.control, colors.tile)).toBeGreaterThanOrEqual(AA_LARGE_TEXT_AND_UI);
      // Effects are outlined in the dark ring color, and their fill shows on a tile.
      expect(contrastRatio(colors.effectHit, colors.tile), 'burst vs tile').toBeGreaterThanOrEqual(AA_LARGE_TEXT_AND_UI);
      expect(contrastRatio(colors.effectMake, colors.tile), 'sparkle vs tile').toBeGreaterThanOrEqual(AA_LARGE_TEXT_AND_UI);
      expect(contrastRatio(colors.effectHit, colors.pcOuter), 'burst outline').toBeGreaterThanOrEqual(AA_LARGE_TEXT_AND_UI);
      expect(contrastRatio(colors.cursor, colors.tile), 'cursor vs tile').toBeGreaterThanOrEqual(AA_LARGE_TEXT_AND_UI);
    });
  }

  it('gives every species slot its own pattern, and the themes their own heads', () => {
    for (const themeId of THEME_IDS) {
      const patterns = ARENA_COLORS[themeId].species.map((style) => style.pattern);
      expect(new Set(patterns).size).toBe(4);
    }
    expect(ARENA_COLORS['spooky-dark'].species.slice(0, 2).map((s) => s.glyph)).toEqual(['ghost', 'pumpkin']);
    expect(ARENA_COLORS['bath-light'].species.slice(0, 2).map((s) => s.glyph)).toEqual(['duck', 'crab']);
  });
});

describe('glyphs', () => {
  it('stay inside their -50..50 box', () => {
    for (const [kind, shapes] of Object.entries(GLYPHS)) {
      for (const shape of shapes) {
        const numbers = shape.kind === 'path' ? (shape.d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number) : [shape.cx, shape.cy];
        for (const n of numbers) expect(Math.abs(n), kind).toBeLessThanOrEqual(50);
        if (shape.kind === 'circle') {
          expect(Math.abs(shape.cx) + shape.r, kind).toBeLessThanOrEqual(52);
          expect(Math.abs(shape.cy) + shape.r, kind).toBeLessThanOrEqual(52);
        }
      }
    }
  });
});
