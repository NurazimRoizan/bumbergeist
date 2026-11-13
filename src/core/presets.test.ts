import { describe, expect, it } from 'vitest';
import { getPresetBelt, OPPONENT_PRESETS } from './presets';
import { getSticker, validateBelt } from './stickers';

const byLevel = (level: number) => {
  const p = OPPONENT_PRESETS.find((x) => x.level === level);
  if (!p) throw new Error(`missing preset ${level}`);
  return p;
};

describe('opponent presets', () => {
  it('has levels 1-4 with the exact belts from the spec', () => {
    expect(OPPONENT_PRESETS.map((p) => p.level)).toEqual([1, 2, 3, 4]);
    expect(byLevel(1).belt).toEqual(['PEEK_HOP', 'SHELL_HIDE', 'CLONE_EGG']);
    // v2: Level 2's second Frog Peek looks up (balance tuning).
    expect(getPresetBelt(byLevel(2)).map((s) => [s.type, s.direction])).toEqual([
      ['PEEK_HOP', 'RIGHT'],
      ['PEEK_HOP', 'UP'],
      ['CLONE_EGG', 'RIGHT'],
      ['BONK_HAMMER', 'UP'],
    ]);
    // v2.1: levels 3 and 4 walk up to their target with a Chase Hop (Bonk reaches 3 tiles).
    expect(byLevel(3).belt).toEqual(['PEEK_FAR', 'BOOT_CHASE', 'BONK_HAMMER']);
    expect(byLevel(4).belt).toEqual(['PEEK_FAR', 'BOOT_CHASE', 'BONK_HAMMER', 'CLONE_EGG']);
  });

  it('presets use the default direction of each sticker (v2), except where tuned on purpose', () => {
    for (const preset of OPPONENT_PRESETS.filter((p) => p.level !== 2)) {
      const belt = getPresetBelt(preset);
      expect(belt).toHaveLength(preset.belt.length);
      for (const slot of belt) expect(slot.direction).toBe(getSticker(slot.type).direction);
    }
  });

  it('L1 has no hammer', () => {
    expect(byLevel(1).belt).not.toContain('BONK_HAMMER');
  });

  it('every preset belt validates and matches its types', () => {
    for (const p of OPPONENT_PRESETS) {
      const belt = getPresetBelt(p);
      expect(validateBelt(belt).ok).toBe(true);
      expect(belt.map((s) => s.type)).toEqual(p.belt.map((item) => (typeof item === 'string' ? item : item.type)));
    }
  });

  it('never describes an opponent as unbeatable; L3 is "Tiny and tricky!"', () => {
    for (const p of OPPONENT_PRESETS) {
      expect(p.description).not.toMatch(/unbeatable|unkillable/i);
    }
    expect(byLevel(3).description).toBe('Tiny and tricky!');
  });
});
