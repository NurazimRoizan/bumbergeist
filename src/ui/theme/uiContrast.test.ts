/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { DISABLED_OPACITY, blend, onBright, uiContrastPairs } from './uiContrastPairs';
import { THEME_IDS, THEMES } from './themes';

/** Component-level contrast, both themes (themed-ui-restyle requirements 2.5 and 6.1). */
describe.each(THEME_IDS)('component contrast: %s', (id) => {
  const theme = THEMES[id];
  const pairs = uiContrastPairs(theme.palette, theme.mode);

  it('declares a real set of pairs', () => {
    expect(pairs.length).toBeGreaterThan(15);
  });

  it.each(pairs.map((pair) => [`${pair.name} >= ${pair.min}`, pair] as const))('%s', (_name, pair) => {
    const ratio = contrastRatio(pair.fg, pair.bg);
    expect(ratio, `${pair.fg} on ${pair.bg} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(pair.min);
  });
});

describe('helpers', () => {
  it('blend mixes by alpha', () => {
    expect(blend('#000000', '#ffffff', 0)).toBe('#ffffff');
    expect(blend('#000000', '#ffffff', 1)).toBe('#000000');
    expect(blend('#000000', '#ffffff', 0.5)).toBe('#808080');
  });

  it('on-bright text is canvas in dark mode and ink in light mode', () => {
    expect(onBright(THEMES['spooky-dark'].palette, 'dark')).toBe(THEMES['spooky-dark'].palette.canvas);
    expect(onBright(THEMES['bath-light'].palette, 'light')).toBe(THEMES['bath-light'].palette.ink);
  });
});

describe('disabled opacity matches the stylesheet', () => {
  const css = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');
  const opacityOf = (selector: string): number => {
    const start = css.indexOf(`${selector} {`);
    const body = css.slice(start, css.indexOf('}', start));
    return Number(/opacity:\s*([0-9.]+)/.exec(body)?.[1]);
  };

  it('card, icon button and button', () => {
    expect(opacityOf(".sticker-card[aria-disabled='true']")).toBe(DISABLED_OPACITY.card);
    expect(opacityOf(".icon-button[aria-disabled='true']")).toBe(DISABLED_OPACITY.iconButton);
    expect(opacityOf('.nb-button:disabled')).toBe(DISABLED_OPACITY.button);
  });
});
