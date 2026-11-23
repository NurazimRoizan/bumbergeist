import { describe, expect, it } from 'vitest';
import { dailyStatusLine } from './statusLine';

describe('dailyStatusLine', () => {
  it('says not played, tried, won with stars, or the streak', () => {
    expect(dailyStatusLine('new', 0, 0)).toBe('Not played yet');
    expect(dailyStatusLine('tried', 0, 0)).toBe('Keep going!');
    expect(dailyStatusLine('won', 3, 5)).toBe('Won today! ★★★');
    expect(dailyStatusLine('won', 1, 1)).toBe('Won today! ★');
    expect(dailyStatusLine('new', 0, 1)).toBe('1 day streak');
    expect(dailyStatusLine('tried', 0, 4)).toBe('4 day streak');
  });
});