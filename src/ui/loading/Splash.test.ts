import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../theme/themes';
import type { ThemeId } from '../theme/themes';
import { SPLASH_VARS, splashColors } from './Splash';

const html = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');

/** The `--sp-*` values of the CSS rule whose selector names the theme (`light` for bath-light; the dark rule is also the default). */
function splashBlock(themeId: ThemeId): Record<string, string> {
  const rules = [...html.matchAll(/([^{}]+)\{([^{}]*--sp-sky-top[^{}]*)\}/g)];
  const wanted = rules.find(([, selector]) => (themeId === 'bath-light' ? selector!.includes("data-theme='bath-light'") : selector!.includes("data-theme='spooky-dark'") && selector!.includes('.splash,')));
  expect(wanted, `a splash rule for ${themeId} in index.html`).toBeDefined();
  const values: Record<string, string> = {};
  for (const [, name, value] of wanted![2]!.matchAll(/(--sp-[a-z-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) values[name!] = value!.toLowerCase();
  return values;
}

describe('the splash in index.html', () => {
  for (const themeId of Object.keys(THEMES) as ThemeId[]) {
    it(`uses the ${themeId} palette colors`, () => {
      const expected = splashColors(themeId);
      const actual = splashBlock(themeId);
      for (const name of SPLASH_VARS) {
        expect(actual[name], `${name} in ${themeId}`).toBe(expected[name].toLowerCase());
      }
    });
  }

  it('defines no splash variable that Splash.ts does not know', () => {
    for (const themeId of Object.keys(THEMES) as ThemeId[]) {
      expect(Object.keys(splashBlock(themeId)).sort()).toEqual([...SPLASH_VARS].sort());
    }
  });

  it('the page background before the stylesheet matches the canvas of each theme', () => {
    expect(html.toLowerCase()).toContain(`background: ${THEMES['spooky-dark'].palette.canvas.toLowerCase()};`);
    expect(html.toLowerCase()).toContain(`background: ${THEMES['bath-light'].palette.canvas.toLowerCase()};`);
  });

  it('the theme-color meta starts as the dark canvas', () => {
    expect(html).toContain(`<meta name="theme-color" content="${THEMES['spooky-dark'].palette.canvas}" />`);
  });

  it('shows the words of requirement 8.2 and the failure message with a Try again button', () => {
    expect(html).toContain('Getting ready...');
    expect(html).toContain('Oops, the toys got stuck!');
    expect(html).toContain('Try again');
  });

  it('reads the saved theme in a try/catch (storage may be blocked)', () => {
    const script = html.slice(html.indexOf('<script>'), html.indexOf('</script>'));
    expect(script).toContain("localStorage.getItem('bumbergeist.theme')");
    expect(script).toMatch(/try\s*{[\s\S]*}\s*catch/);
  });
});

describe('splashColors', () => {
  it('the outline is the dark canvas in dark mode and the ink in light mode (the --on-bright color)', () => {
    expect(splashColors('spooky-dark')['--sp-line']).toBe(THEMES['spooky-dark'].palette.canvas);
    expect(splashColors('bath-light')['--sp-line']).toBe(THEMES['bath-light'].palette.ink);
  });
});
