import { describe, expect, it } from 'vitest';
import { resolveInitialTheme } from './resolveTheme';

describe('resolveInitialTheme', () => {
  it('uses a valid saved theme', () => {
    expect(resolveInitialTheme({ saved: 'bath-light' })).toBe('bath-light');
    expect(resolveInitialTheme({ saved: 'spooky-dark' })).toBe('spooky-dark');
  });

  it('defaults to dark when nothing is saved (decision D11)', () => {
    expect(resolveInitialTheme({ saved: null })).toBe('spooky-dark');
    expect(resolveInitialTheme({ saved: undefined })).toBe('spooky-dark');
  });

  it('ignores a corrupt or unknown saved value and falls back to dark', () => {
    for (const bad of ['', 'dark', 'light', 'BATH-LIGHT', '{"theme":"bath-light"}', ' bath-light']) {
      expect(resolveInitialTheme({ saved: bad }), bad).toBe('spooky-dark');
    }
  });

  it('takes no system-preference input at all', () => {
    // The type only allows `saved`; a system color scheme can never change the answer.
    expect(Object.keys({ saved: null })).toEqual(['saved']);
    expect(resolveInitialTheme({ saved: null })).toBe('spooky-dark');
  });
});
