import { beforeAll, describe, expect, it, vi } from 'vitest';
import { assemblePreset, createGame, step } from '../../../core/darwin';
import { ARENA_COLORS } from './arenaColors';
import { drawArena } from './draw';
import { layoutForTile } from './layout';
import { viewOfGame } from './view';

/** A canvas context that only counts what is asked of it. */
const recorder = (): { ctx: CanvasRenderingContext2D; counts: Map<string, number> } => {
  const counts = new Map<string, number>();
  const ctx = new Proxy(
    {},
    {
      get: (_target, name: string) => {
        if (name === 'measureText') return () => ({ width: 0 });
        return (): void => {
          counts.set(name, (counts.get(name) ?? 0) + 1);
        };
      },
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, counts };
};

const gameOf = (arenaSize: number) => {
  const species = (['replicator', 'hunter'] as const).map((id) => {
    const result = assemblePreset(id);
    if (!result.ok) throw new Error(id);
    return result.species;
  });
  const game = createGame({ species, arenaSize, protectedLimit: 20, timeLimit: 100_000, loopLimit: 2000, seed: 4 });
  step(game, 3000);
  return game;
};

const total = (counts: Map<string, number>): number => [...counts.values()].reduce((sum, value) => sum + value, 0);

describe('drawing only what is in view', () => {
  // The glyphs are SVG paths; the recorder has no canvas, so a path is just an object.
  beforeAll(() => {
    vi.stubGlobal(
      'Path2D',
      class {
        constructor() {
          return new Proxy(this, { get: (_target, name) => (typeof name === 'string' ? () => undefined : undefined) });
        }
      },
    );
  });

  const view = viewOfGame(gameOf(10000));
  const colors = ARENA_COLORS['spooky-dark'];
  // A zoomed layout: 10,000 cells in rows of 100, 24 px tiles.
  const layout = layoutForTile(10000, 100, 24);

  it('draws far less when the view is a small part of the layout, and the same when it is all of it', () => {
    const everything = recorder();
    drawArena(everything.ctx, layout, view, colors);
    const all = recorder();
    drawArena(all.ctx, layout, view, colors, { viewport: { x: 0, y: 0, w: layout.width, h: layout.height } });
    const part = recorder();
    drawArena(part.ctx, layout, view, colors, { viewport: { x: 1000, y: 1000, w: 300, h: 200 } });
    expect(total(all.counts)).toBe(total(everything.counts));
    expect(total(part.counts)).toBeLessThan(total(everything.counts) / 10);
    expect(total(part.counts)).toBeGreaterThan(0);
  });

  it('draws nothing of the cells when the view is outside the layout', () => {
    const outside = recorder();
    drawArena(outside.ctx, layout, view, colors, { viewport: { x: layout.width + 500, y: layout.height + 500, w: 100, h: 100 } });
    expect(outside.counts.get('rect') ?? 0).toBe(0);
    expect(outside.counts.get('roundRect') ?? 0).toBeLessThan(5);
  });
});
