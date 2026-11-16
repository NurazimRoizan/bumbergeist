import { describe, expect, it } from 'vitest';
import { THEME_IDS } from '../ui/theme/themes';
import { badgeKey } from './badgeTextures';

describe('badge texture cache keys', () => {
  it('gives every theme and badge its own key', () => {
    const badges = ['LOCKED', 'SHIELDED', 'SLEEPING'] as const;
    const keys = THEME_IDS.flatMap((theme) => badges.map((badge) => badgeKey(theme, badge)));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('is stable and readable', () => {
    expect(badgeKey('spooky-dark', 'SLEEPING')).toBe('spooky-dark:SLEEPING');
    expect(badgeKey('bath-light', 'LOCKED')).toBe('bath-light:LOCKED');
  });
});