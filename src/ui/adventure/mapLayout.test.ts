import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../campaign/levels';
import { CURRENT_SIZE, MAX_MAP_WIDTH, MIN_MAP_WIDTH, NODE_SIZE, mapLayout, scrollToCentre } from './mapLayout';

const overlap = (a: { x: number; y: number; size: number }, b: { x: number; y: number; size: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y) < (a.size + b.size) / 2;

describe('mapLayout', () => {
  it.each([320, 360, 390, 768, 1366])('at %i px: every node fits, none overlap, level 1 is lowest', (w) => {
    const map = mapLayout(LEVELS, w, { currentId: 'C2-3' });
    expect(map.width).toBe(Math.min(MAX_MAP_WIDTH, Math.max(MIN_MAP_WIDTH, w)));
    expect(map.nodes).toHaveLength(LEVELS.length);
    const all = [{ ...map.learn }, ...map.nodes];
    for (const n of all) {
      expect(n.x - n.size / 2).toBeGreaterThanOrEqual(0);
      expect(n.x + n.size / 2).toBeLessThanOrEqual(map.width);
      expect(n.y - n.size / 2).toBeGreaterThanOrEqual(0);
      expect(n.y + n.size / 2).toBeLessThanOrEqual(map.height);
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(overlap(all[i]!, all[j]!)).toBe(false);
    // From the bottom up: the Learn node, then level 1, 2, 3 ...
    const ys = all.map((n) => n.y);
    expect(ys).toEqual([...ys].sort((a, b) => b - a));
  });

  it('draws the current level larger, and only that one', () => {
    const map = mapLayout(LEVELS, 360, { currentId: 'C1-3' });
    expect(map.nodes.filter((n) => n.current).map((n) => n.id)).toEqual(['C1-3']);
    expect(map.nodes.find((n) => n.id === 'C1-3')?.size).toBe(CURRENT_SIZE);
    expect(map.nodes.find((n) => n.id === 'C1-4')?.size).toBe(NODE_SIZE);
    expect(mapLayout(LEVELS, 360).nodes.some((n) => n.current)).toBe(false);
  });

  it('keeps nodes at least 56 px (requirement 6.4)', () => {
    expect(NODE_SIZE).toBeGreaterThanOrEqual(56);
  });

  it('puts one banner below the first node of each chapter, not over any node', () => {
    const map = mapLayout(LEVELS, 360);
    const chapters = [...new Set(LEVELS.map((l) => l.chapter))];
    expect(map.banners.map((b) => b.chapter)).toEqual(chapters);
    for (const banner of map.banners) {
      const first = map.nodes.find((n) => n.chapter === banner.chapter)!;
      expect(banner.y).toBeGreaterThan(first.y + first.size / 2);
      for (const n of [map.learn, ...map.nodes]) {
        const nodeTop = n.y - n.size / 2;
        const nodeBottom = n.y + n.size / 2;
        expect(nodeBottom <= banner.y || nodeTop >= banner.y + banner.height).toBe(true);
      }
    }
  });

  it('has a path through the Learn node and every level', () => {
    const map = mapLayout(LEVELS, 360);
    expect(map.path.startsWith(`M ${map.learn.x} ${map.learn.y}`)).toBe(true);
    expect((map.path.match(/ C /g) ?? []).length).toBe(LEVELS.length);
    const last = map.nodes.at(-1)!;
    expect(map.path.endsWith(`${last.x} ${last.y}`)).toBe(true);
  });

  it('is the same for the same input, and orders levels by number', () => {
    const shuffled = [...LEVELS].reverse();
    expect(mapLayout(shuffled, 400)).toEqual(mapLayout(LEVELS, 400));
  });

  it('handles an empty list', () => {
    const map = mapLayout([], 360);
    expect(map.nodes).toEqual([]);
    expect(map.banners).toEqual([]);
    expect(map.path.startsWith('M ')).toBe(true);
  });
});

describe('scrollToCentre', () => {
  it('centres a point and stays inside the map', () => {
    expect(scrollToCentre(1000, 400, 3000)).toBe(800);
    expect(scrollToCentre(100, 400, 3000)).toBe(0);
    expect(scrollToCentre(2950, 400, 3000)).toBe(2600);
    expect(scrollToCentre(100, 400, 300)).toBe(0);
  });
});
