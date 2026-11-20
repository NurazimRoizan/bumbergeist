import { describe, expect, it } from 'vitest';
import { mapScroll, nodeLabel } from './nodeLabel';

describe('nodeLabel', () => {
  it('says the number, the state and the stars in words', () => {
    expect(nodeLabel(3, 'open', 2)).toBe('Level 3, open, 2 stars');
    expect(nodeLabel(1, 'open', 1)).toBe('Level 1, open, 1 star');
    expect(nodeLabel(4, 'current', 0)).toBe('Level 4, next up, no stars yet');
    expect(nodeLabel(9, 'locked', 0)).toBe('Level 9, locked');
  });
});

describe('mapScroll', () => {
  it('keeps and forgets the scroll position', () => {
    mapScroll.forget();
    expect(mapScroll.get()).toBeNull();
    mapScroll.set(420);
    expect(mapScroll.get()).toBe(420);
    mapScroll.forget();
    expect(mapScroll.get()).toBeNull();
  });
});
