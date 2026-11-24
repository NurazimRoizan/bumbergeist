/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * ui-polish-spacing requirement 1: the Darwin screen, the home screen and the settings modal take every gap and
 * padding from the `--space-*` scale in `src/index.css`. Like `styleContract.test.ts`, this reads the stylesheets as
 * text (the project has no DOM test library), so it guards the source, not the rendered result. The rendered result
 * is checked by `npm run darwin-layout` and `scripts/home-fit.mjs`.
 *
 * Scope (design 3.3): all of `darwin.css`; in `index.css` only the rules whose selectors start with `.home`,
 * `.nb-button.home__`, `.settings` or `.nb-button.settings-`. Shared rules (`.nb-button`, `.bottom-sheet`,
 * `.sound-panel`, `.icon-button`) keep their values because the kids' game uses them.
 */

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const indexCss = read('../index.css');
const darwinCss = read('./darwin/darwin.css');

// A blank file would make every check below pass for the wrong reason.
if (indexCss.length < 1000 || darwinCss.length < 1000) throw new Error('spacingContract: a stylesheet was read as empty');

interface Declaration {
  readonly line: number;
  readonly selector: string;
  readonly property: string;
  readonly value: string;
}

/** Flat CSS rules (the stylesheets have no nesting); media blocks are flattened. */
const declarationsOf = (css: string): Declaration[] => {
  const found: Declaration[] = [];
  for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = (rule[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();
    const body = rule[2] ?? '';
    const bodyStart = (rule.index ?? 0) + (rule[1] ?? '').length + 1;
    for (const decl of body.matchAll(/(?:^|[;\s])((?:padding|margin|gap|row-gap|column-gap)[a-z-]*)\s*:\s*([^;]+)/g)) {
      const offset = bodyStart + (decl.index ?? 0);
      found.push({
        line: css.slice(0, offset).split('\n').length,
        selector,
        property: decl[1] ?? '',
        value: (decl[2] ?? '').trim(),
      });
    }
  }
  return found;
};

/** A pixel literal other than 0 that is not a calc() mixing in a token. */
const hardCoded = (value: string): boolean => {
  if (!/(^|[^\d.-])-?\d*\.?\d+px\b/.test(value)) return false;
  const onlyZero = Array.from(value.matchAll(/(-?\d*\.?\d+)px\b/g)).every((m) => Number(m[1]) === 0);
  if (onlyZero) return false;
  return !(value.includes('calc(') && value.includes('var(--space-'));
};

const IN_SCOPE_PREFIXES = ['.home', '.nb-button.home__', '.settings', '.nb-button.settings-'];
const inScope = (selector: string): boolean =>
  selector.split(',').every((part) => IN_SCOPE_PREFIXES.some((prefix) => part.trim().startsWith(prefix)));

const offenders = (file: string, list: readonly Declaration[]): string[] =>
  list.filter((d) => hardCoded(d.value)).map((d) => `${file}:${d.line} ${d.selector} { ${d.property}: ${d.value} }`);

describe('the spacing scale', () => {
  it('is defined in 4 pixel steps, in order', () => {
    const values = Array.from(indexCss.matchAll(/^\s*--space-(\d):\s*(\d+)px;/gm)).map((m) => [Number(m[1]), Number(m[2])] as const);
    expect(values.map(([n]) => n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(values.map(([, px]) => px)).toEqual([4, 8, 12, 16, 24, 32, 48, 64]);
    for (const [, px] of values) expect(px % 4).toBe(0);
  });

  it('keeps --gap equal to --space-2', () => {
    expect(indexCss).toMatch(/^\s*--gap:\s*var\(--space-2\);/m);
  });

  it('only uses tokens that are defined', () => {
    const defined = new Set(Array.from(indexCss.matchAll(/^\s*(--space-\d):/gm)).map((m) => m[1]));
    const used = new Set([...indexCss.matchAll(/var\((--space-\d+)\)/g), ...darwinCss.matchAll(/var\((--space-\d+)\)/g)].map((m) => m[1]));
    for (const name of used) expect(defined.has(name), `${name} is used but not defined`).toBe(true);
  });
});

describe('no hard-coded spacing in the scoped rules', () => {
  it('darwin.css', () => {
    expect(offenders('darwin.css', declarationsOf(darwinCss))).toEqual([]);
  });

  it('the home screen rules in index.css', () => {
    const rules = declarationsOf(indexCss).filter((d) => inScope(d.selector) && d.selector.includes('home'));
    expect(rules.length).toBeGreaterThan(5);
    expect(offenders('index.css', rules)).toEqual([]);
  });

  it('the settings modal rules in index.css', () => {
    const rules = declarationsOf(indexCss).filter((d) => inScope(d.selector) && d.selector.includes('settings'));
    expect(rules.length).toBeGreaterThan(3);
    expect(offenders('index.css', rules)).toEqual([]);
  });
});

describe('the checker itself', () => {
  it('flags pixel spacing and accepts tokens, zero, auto, em and calc with a token', () => {
    expect(hardCoded('12px')).toBe(true);
    expect(hardCoded('0 16px')).toBe(true);
    expect(hardCoded('4px 12px 4px 0')).toBe(true);
    expect(hardCoded('0')).toBe(false);
    expect(hardCoded('0px')).toBe(false);
    expect(hardCoded('0 auto')).toBe(false);
    expect(hardCoded('1.2em')).toBe(false);
    expect(hardCoded('var(--space-3)')).toBe(false);
    expect(hardCoded('var(--space-1) var(--space-3)')).toBe(false);
    expect(hardCoded('calc(var(--space-4) + env(safe-area-inset-bottom))')).toBe(false);
    expect(hardCoded('calc(16px + env(safe-area-inset-bottom))')).toBe(true);
    expect(hardCoded('env(safe-area-inset-top) env(safe-area-inset-right)')).toBe(false);
  });

  it('keeps shared selectors out of scope', () => {
    expect(inScope('.nb-button')).toBe(false);
    expect(inScope('.bottom-sheet')).toBe(false);
    expect(inScope('.sound-panel')).toBe(false);
    expect(inScope('.home__actions')).toBe(true);
    expect(inScope('.nb-button.home__play')).toBe(true);
    expect(inScope('.settings__section')).toBe(true);
  });
});
