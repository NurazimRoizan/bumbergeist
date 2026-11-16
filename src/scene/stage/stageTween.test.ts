import { describe, expect, it } from 'vitest';
import { clamp01, hexToRgb, lerp, lerpRgb, lerpVec3, rgbToHex } from './stageTween';

describe('lerp', () => {
  it('returns the endpoints and the midpoint', () => {
    expect(lerp(2, 10, 0)).toBe(2);
    expect(lerp(2, 10, 1)).toBe(10);
    expect(lerp(2, 10, 0.5)).toBe(6);
  });
});

describe('clamp01', () => {
  it('limits to 0..1 and maps NaN to 0', () => {
    expect(clamp01(-3)).toBe(0);
    expect(clamp01(4)).toBe(1);
    expect(clamp01(0.25)).toBe(0.25);
    expect(clamp01(Number.NaN)).toBe(0);
  });
});

describe('hex conversion', () => {
  it('round-trips colors', () => {
    for (const hex of ['#000000', '#FFFFFF', '#15112B', '#FF8A1F', '#7CF5B0']) {
      expect(rgbToHex(hexToRgb(hex))).toBe(hex);
    }
  });

  it('parses channels', () => {
    expect(hexToRgb('#FF8000')).toEqual({ r: 255, g: 128, b: 0 });
  });

  it('accepts lower case and writes into the supplied object', () => {
    const out = { r: 0, g: 0, b: 0 };
    expect(hexToRgb('#0a0b0c', out)).toBe(out);
    expect(out).toEqual({ r: 10, g: 11, b: 12 });
  });

  it('rejects malformed colors', () => {
    expect(() => hexToRgb('red')).toThrow();
    expect(() => hexToRgb('#FFF')).toThrow();
  });

  it('clamps and rounds when converting back', () => {
    expect(rgbToHex({ r: -5, g: 300, b: 127.6 })).toBe('#00FF80');
  });
});

describe('lerpRgb', () => {
  const black = { r: 0, g: 0, b: 0 };
  const white = { r: 255, g: 255, b: 255 };

  it('returns the endpoints and midpoint', () => {
    const out = { r: 0, g: 0, b: 0 };
    expect(lerpRgb(black, white, 0, out)).toEqual(black);
    expect(lerpRgb(black, white, 1, out)).toEqual(white);
    expect(lerpRgb(black, white, 0.5, out)).toEqual({ r: 127.5, g: 127.5, b: 127.5 });
  });

  it('writes into the supplied output and clamps t', () => {
    const out = { r: 0, g: 0, b: 0 };
    expect(lerpRgb(black, white, 2, out)).toBe(out);
    expect(out).toEqual(white);
    lerpRgb(black, white, -1, out);
    expect(out).toEqual(black);
  });
});

describe('lerpVec3', () => {
  it('blends each component into the output', () => {
    const out: [number, number, number] = [0, 0, 0];
    expect(lerpVec3([0, 10, -4], [4, 20, 4], 0.5, out)).toBe(out);
    expect(out).toEqual([2, 15, 0]);
  });
});
