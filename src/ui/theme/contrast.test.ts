import { describe, expect, it } from 'vitest';
import { AA_LARGE_TEXT_AND_UI, AA_TEXT, contrastRatio, parseHex, relativeLuminance } from './contrast';

describe('parseHex', () => {
  it('parses six-digit hex in any case', () => {
    expect(parseHex('#FF8A1F')).toEqual([255, 138, 31]);
    expect(parseHex('#ff8a1f')).toEqual([255, 138, 31]);
  });

  it('expands three-digit hex', () => {
    expect(parseHex('#0af')).toEqual([0, 170, 255]);
  });

  it('rejects anything that is not a hex color', () => {
    for (const bad of ['', 'red', '#12', '#12345', '#1234567', 'FFFFFF', '#GGGGGG', 'rgb(0,0,0)']) {
      expect(() => parseHex(bad), bad).toThrow();
    }
  });
});

describe('relativeLuminance', () => {
  it('is 0 for black and 1 for white', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 10);
  });

  it('matches the WCAG weights for pure channels', () => {
    expect(relativeLuminance('#FF0000')).toBeCloseTo(0.2126, 4);
    expect(relativeLuminance('#00FF00')).toBeCloseTo(0.7152, 4);
    expect(relativeLuminance('#0000FF')).toBeCloseTo(0.0722, 4);
  });
});

describe('contrastRatio', () => {
  it('is 21 for black on white', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 10);
  });

  it('is 1 for identical colors', () => {
    expect(contrastRatio('#7C6BD6', '#7C6BD6')).toBeCloseTo(1, 10);
  });

  it('is symmetric', () => {
    expect(contrastRatio('#15112B', '#F4EEFF')).toBeCloseTo(contrastRatio('#F4EEFF', '#15112B'), 10);
  });

  it('matches known reference values', () => {
    // #777777 on white is the textbook borderline pair: about 4.48:1.
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    // #767676 on white is the darkest gray that passes AA for normal text: about 4.54:1.
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
  });

  it('exposes the AA thresholds', () => {
    expect(AA_TEXT).toBe(4.5);
    expect(AA_LARGE_TEXT_AND_UI).toBe(3);
  });
});
