import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getSticker, STICKER_TYPES } from '../core';
import { MAX_STICKER_NAME_LENGTH, stickerName } from './stickerCopy';

describe('sticker names (D72)', () => {
  it('renames only the two Peeks, so Peek, Far Peek and Dizzy Peek read as a family', () => {
    expect(stickerName('PEEK_HOP')).toBe('Peek');
    expect(stickerName('PEEK_FAR')).toBe('Far Peek');
    expect(stickerName('PEEK_SPIN')).toBe('Dizzy Peek');
    for (const type of STICKER_TYPES) {
      if (type === 'PEEK_HOP' || type === 'PEEK_FAR') continue;
      expect(stickerName(type), type).toBe(getSticker(type).name);
    }
  });

  it('gives every sticker a different, short, non-empty name', () => {
    const names = STICKER_TYPES.map(stickerName);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) {
      expect(name.trim()).not.toBe('');
      expect(name.length, name).toBeLessThanOrEqual(MAX_STICKER_NAME_LENGTH);
    }
  });

  it('keeps the engine\'s own names in src/core (they are not edited)', () => {
    expect(getSticker('PEEK_HOP').name).toBe('Frog Peek');
    expect(getSticker('PEEK_FAR').name).toBe('Far Scope');
  });
});

/** No component may print the core name directly: that would bring "Frog Peek" back on one screen. */
describe('no UI file prints a sticker\'s core name', () => {
  const SRC = join(__dirname, '..');
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((entry) => {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) return entry === 'core' ? [] : files(path);
      return /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry) ? [path] : [];
    });

  it('has no sticker.name or getSticker(...).name outside src/core', () => {
    const offenders = files(SRC)
      .filter((path) => !path.endsWith('stickerCopy.ts')) // the one place that may read the core name
      .filter((path) => /\bsticker\.name\b|getSticker\([^)]*\)\.name\b/.test(readFileSync(path, 'utf8')));
    expect(offenders.map((p) => p.replace(SRC, ''))).toEqual([]);
  });
});
