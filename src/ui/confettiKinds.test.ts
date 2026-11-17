import { describe, expect, it } from 'vitest';
import { THEME_IDS, THEMES } from './theme/themes';
import { CONFETTI_SHAPES, confettiKinds, duckImage, flowerImage } from './confettiKinds';

const seeded = (seed: number): (() => number) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

describe.each(THEME_IDS)('confettiKinds (%s)', (themeId) => {
  const allowed = THEMES[themeId].scene.confetti.kinds;

  it('returns the requested count, and none for 0 or negative', () => {
    expect(confettiKinds(themeId, 70, seeded(1))).toHaveLength(70);
    expect(confettiKinds(themeId, 0, seeded(1))).toEqual([]);
    expect(confettiKinds(themeId, -3, seeded(1))).toEqual([]);
  });

  it('only uses kinds from the theme, and uses every one of them in a burst', () => {
    const kinds = confettiKinds(themeId, 70, seeded(2));
    for (const kind of kinds) expect(allowed).toContain(kind);
    expect(new Set(kinds)).toEqual(new Set(allowed));
  });

  it('is deterministic for the same random sequence', () => {
    expect(confettiKinds(themeId, 40, seeded(5))).toEqual(confettiKinds(themeId, 40, seeded(5)));
  });

  it('survives the most extreme random sources', () => {
    for (const extreme of [() => 0, () => 0.999999999]) {
      for (const kind of confettiKinds(themeId, 10, extreme)) expect(allowed).toContain(kind);
    }
  });
});

describe('the two themes', () => {
  it('have different shapes: stars, candy corn and bats at night; bubbles, ducks and flowers by day', () => {
    const dark = THEMES['spooky-dark'].scene.confetti.kinds;
    const light = THEMES['bath-light'].scene.confetti.kinds;
    expect(dark).toEqual(expect.arrayContaining(['star', 'candyCorn', 'bat']));
    expect(light).toEqual(expect.arrayContaining(['bubble', 'duck', 'flower']));
  });
});

describe('CONFETTI_SHAPES', () => {
  it('describes every kind any theme can use, with a unique CSS class', () => {
    const used = new Set(THEME_IDS.flatMap((id) => THEMES[id].scene.confetti.kinds));
    for (const kind of used) expect(CONFETTI_SHAPES[kind]).toBeDefined();
    const classes = Object.values(CONFETTI_SHAPES).map((s) => s.cssClass);
    expect(new Set(classes).size).toBe(classes.length);
  });
});

describe('SVG data URIs', () => {
  it('are url() values with an escaped svg', () => {
    for (const image of [duckImage(), flowerImage('#FF6B57')]) {
      expect(image.startsWith('url("data:image/svg+xml,')).toBe(true);
      expect(image).not.toMatch(/[<>]/);
    }
  });

  it('puts the piece color into the flower', () => {
    expect(decodeURIComponent(flowerImage('#7CC8FF'))).toContain('fill="#7CC8FF"');
  });
});
