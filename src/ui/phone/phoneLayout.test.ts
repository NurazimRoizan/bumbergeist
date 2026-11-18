import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getSticker } from '../../core';
import {
  PHONE_MAX_WIDTH,
  PHONE_MEDIA_QUERY,
  isPhoneLayout,
  phoneCardSize,
  phoneSlotSize,
} from './phoneLayout';
import { MAX_SHORT_TIP_LENGTH, SHORT_TIPS, SHORT_TIP_TYPES } from './shortTips';

describe('isPhoneLayout', () => {
  it('accepts portrait phones, including the smallest and largest in the test matrix', () => {
    expect(isPhoneLayout(360, 640)).toBe(true);
    expect(isPhoneLayout(375, 667)).toBe(true);
    expect(isPhoneLayout(430, 932)).toBe(true);
  });

  it('treats exactly 640 wide as a phone and 641 as not', () => {
    expect(isPhoneLayout(640, 960)).toBe(true);
    expect(isPhoneLayout(641, 960)).toBe(false);
  });

  it('treats a square screen as portrait (the media query is max-aspect-ratio 1/1)', () => {
    expect(isPhoneLayout(600, 600)).toBe(true);
  });

  it('rejects landscape phones', () => {
    expect(isPhoneLayout(844, 390)).toBe(false);
    expect(isPhoneLayout(640, 360)).toBe(false);
  });

  it('rejects tablets in portrait and desktop windows', () => {
    expect(isPhoneLayout(768, 1024)).toBe(false);
    expect(isPhoneLayout(1366, 768)).toBe(false);
  });
});

describe('phone sizes', () => {
  it('clamps the slot between 48 and 64 px', () => {
    expect(phoneSlotSize(320)).toBe(48);
    expect(phoneSlotSize(360)).toBeCloseTo(54);
    expect(phoneSlotSize(430)).toBeCloseTo(64);
    expect(phoneSlotSize(640)).toBe(64);
  });

  it('clamps the card between 72 and 88 px', () => {
    expect(phoneCardSize(320)).toBe(72);
    expect(phoneCardSize(390)).toBeCloseTo(78);
    expect(phoneCardSize(640)).toBe(88);
  });

  it('fits six slots and five gaps of 4 px in 360 px with 8 px to spare at each side', () => {
    expect(6 * phoneSlotSize(360) + 5 * 4 + 16).toBeLessThanOrEqual(360);
  });
});

describe('the stylesheet and the helper agree', () => {
  const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');

  it('uses the same media query as PHONE_MEDIA_QUERY', () => {
    expect(css).toContain(`@media ${PHONE_MEDIA_QUERY}`);
  });

  it('uses the same width in the slot clamp', () => {
    expect(PHONE_MAX_WIDTH).toBe(640);
    expect(css).toContain('clamp(48px, 15vw, 64px)');
  });
});

describe('short sticker tips', () => {
  it('has a non-empty one-line tip for every sticker, shorter than the core text', () => {
    for (const type of SHORT_TIP_TYPES) {
      const tip = SHORT_TIPS[type];
      expect(tip.length).toBeGreaterThan(0);
      expect(tip.length).toBeLessThanOrEqual(MAX_SHORT_TIP_LENGTH);
      expect(tip.length).toBeLessThan(getSticker(type).tooltip.length);
    }
  });
});
