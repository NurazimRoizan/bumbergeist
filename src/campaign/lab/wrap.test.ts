import { describe, expect, it } from 'vitest';
import { flatDistance, isWrapReach } from './wrap';

describe('wrap reach', () => {
  it('measures rows plus columns on a flat board', () => {
    expect(flatDistance(0, 7)).toBe(7);
    expect(flatDistance(0, 63)).toBe(14);
    expect(flatDistance(27, 27)).toBe(0);
  });

  it('is true only when the Bonk reaches by looping round an edge', () => {
    expect(isWrapReach(16, 23)).toBe(true); // row 2: left edge to right edge, 1 step round
    expect(isWrapReach(3, 59)).toBe(true); // column 3: top to bottom, 1 step round
    expect(isWrapReach(16, 18)).toBe(false); // near on the flat board too
    expect(isWrapReach(0, 36)).toBe(false); // far both ways
  });
});
