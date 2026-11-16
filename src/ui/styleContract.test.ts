/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CSS_VAR_NAMES, paletteToCssVars } from './theme/cssVars';
import { BATH_LIGHT } from './theme/palettes';
import { LONG_PRESS_MS } from './useLongPress';

/**
 * Guards for UI bugs that were found and fixed while building the kid-friendly UI. They read the
 * stylesheet and sources as text (the project has no DOM test library), so they only protect the
 * specific causes, not the whole behavior. The behavior was verified in a browser when it was fixed.
 */

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const css = read('../index.css');
const html = read('../../index.html');
const slotSource = read('./Slot.tsx');
const popoverSource = read('./SlotPopover.tsx');

// A blank file would make every check below pass or fail for the wrong reason.
if (css.length < 1000 || html.length < 100 || slotSource.length < 100 || popoverSource.length < 100) {
  throw new Error('styleContract: a source file was read as empty');
}

interface Rule {
  selector: string;
  body: string;
}

/** Flat CSS rules (the stylesheet has no nesting); media/container blocks are flattened. */
const rules: Rule[] = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g)).map((m) => ({
  selector: (m[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '').trim(),
  body: m[2] ?? '',
}));

const rulesFor = (selector: string): Rule[] =>
  rules.filter((r) => r.selector.split(',').some((part) => part.trim() === selector));

describe('belt drag preview', () => {
  it('slides stickers only while previewing; the base belt item has no transition', () => {
    // Bug: the slide ran on every item all the time, so on drop the old offsets animated back and
    // the stickers visibly slid after landing.
    for (const rule of rulesFor('.belt__item')) expect(rule.body).not.toMatch(/transition/);
    const previewing = rulesFor('.belt--previewing .belt__item');
    expect(previewing.some((r) => /transition:\s*transform/.test(r.body))).toBe(true);
  });

  it('the direction badge pops only through a conditional class', () => {
    // Bug: the badge popped whenever a different sticker landed in a slot (after a reorder).
    expect(slotSource).not.toMatch(/className="slot__arrow slot__arrow--pop"/);
    expect(slotSource).toMatch(/shown\.pop/);
  });
});

describe('layout stability', () => {
  it('reserves room for the description so the dock never changes height', () => {
    const caption = rulesFor('.nudge__caption');
    expect(caption.some((r) => /min-height:\s*(?:calc\()?2\.6em/.test(r.body))).toBe(true);
  });

  it('keeps padding around the scroll area so corner badges are not clipped', () => {
    // Bug: the direction badge and the selected check overhang a slot's corner and were cut off.
    const scroll = rulesFor('.dock__scroll');
    expect(scroll.some((r) => /padding:/.test(r.body))).toBe(true);
  });

  it('draws the Toybox cards narrow enough for eight in a row on an iPad in portrait', () => {
    const toybox = rulesFor('.toybox');
    expect(toybox.some((r) => /minmax\(76px/.test(r.body))).toBe(true);
  });

  it('keeps the popover clear of the header', () => {
    // Bug: it overlapped the header's bottom edge in landscape.
    expect(popoverSource).toMatch(/headerBottom/);
  });
});

describe('touch behavior', () => {
  it('draggable slots and cards hand the gesture to the app (no page scroll or zoom under a drag)', () => {
    const rule = rulesFor('.nb-button.slot');
    expect(rule.some((r) => /touch-action:\s*none/.test(r.body))).toBe(true);
    expect(rulesFor('.nb-button.sticker-card').some((r) => /touch-action:\s*none/.test(r.body))).toBe(true);
  });

  it('uses the safe-area viewport', () => {
    expect(html).toMatch(/viewport-fit=cover/);
  });

  it('long-press is slow enough that a deliberate slow tap still adds the sticker', () => {
    // Bug: at 400 ms a slightly slow tap showed the description instead of adding the sticker.
    expect(LONG_PRESS_MS).toBeGreaterThanOrEqual(500);
    expect(LONG_PRESS_MS).toBeLessThanOrEqual(800);
  });

  it('the popover takes keyboard focus only after it is placed', () => {
    // Bug: it tried to focus while hidden for measuring, which silently fails.
    expect(popoverSource).toMatch(/!takeFocus \|\| !placed/);
  });
});

describe('reduced motion', () => {
  it('switches off the wobble, the pop, the slide and the drop marker', () => {
    const block = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    for (const name of ['.slot__body--wobble', '.slot__arrow--pop', '.belt--previewing .belt__item', '.drop-slot']) {
      expect(block).toContain(name);
    }
  });
});



describe('theme colors in the stylesheet', () => {
  const produced = new Set<string>(CSS_VAR_NAMES);
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  // The first :root block holds the fallback palette (and non-color tokens); it is the only place raw colors may live.
  const fallbackStart = withoutComments.indexOf(':root {');
  const fallbackEnd = withoutComments.indexOf('\n}', fallbackStart);
  const fallbackBlock = withoutComments.slice(fallbackStart, fallbackEnd);
  const outsideFallback = withoutComments.slice(0, fallbackStart) + withoutComments.slice(fallbackEnd);

  it('finds the fallback block', () => {
    expect(fallbackStart).toBeGreaterThanOrEqual(0);
    expect(fallbackBlock).toContain('--color-canvas');
  });

  it('only references --color-* variables that a palette key produces', () => {
    const used = new Set(Array.from(css.matchAll(/var\((--color-[a-z0-9-]+)/g), (m) => m[1] ?? ''));
    expect(used.size).toBeGreaterThan(0);
    for (const name of used) expect(produced.has(name), `${name} is not produced by paletteToCssVars`).toBe(true);
  });

  it('mentions every palette variable at least once (the fallback block declares them all)', () => {
    for (const name of produced) expect(css, `${name} is missing from index.css`).toContain(`${name}:`);
  });

  it('keeps the fallback values equal to the Bath Time palette', () => {
    const expected = paletteToCssVars(BATH_LIGHT);
    for (const [name, value] of Object.entries(expected)) {
      const declared = new RegExp(`${name}:\\s*([^;]+);`).exec(fallbackBlock)?.[1]?.trim().toLowerCase();
      expect(declared, name).toBe(value.toLowerCase());
    }
  });

  it('has no raw color outside the fallback block', () => {
    // Allowed: named keywords such as `black` / `transparent` inside color-mix(), and var(--color-*).
    expect(outsideFallback.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(outsideFallback.match(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/g) ?? []).toEqual([]);
  });

  it('no longer uses the pre-theme color variable names', () => {
    expect(css).not.toMatch(/var\(--(?:ink|canvas|surface|surface-2|tile-empty|player|enemy|peek|lock|lock-text|go|focus)\)/);
  });
});

describe('text on bright fills', () => {
  // `--on-bright` is dark text. It is only readable on a bright fill, so a rule that uses it must
  // set one itself (or be a family-colored D-pad button, whose fill comes from `--cat`).
  const BRIGHT_FILL = /background:\s*var\(--(?:color-(?:peek|go|player|enemy|cat-[a-z]+)|cat)\)/;

  it('uses --on-bright only in rules that also set a bright fill', () => {
    const users = rules.filter((r) => /color:\s*var\(--on-bright\)/.test(r.body));
    expect(users.length).toBeGreaterThan(0);
    for (const rule of users) {
      const isFamilyDpad = /\.dpad--(?:see|hit|move|make|protect)/.test(rule.selector);
      expect(isFamilyDpad || BRIGHT_FILL.test(rule.body), `${rule.selector} uses --on-bright on a non-bright fill`).toBe(true);
    }
  });
});

describe('theme switch', () => {
  it('has a fade rule that is tied to the fading class and skips canvas', () => {
    const fade = rules.filter((r) => r.selector.includes('html.theme-fading'));
    expect(fade.length).toBeGreaterThan(0);
    expect(fade.some((r) => r.selector.includes(':not(canvas)') && /transition:/.test(r.body))).toBe(true);
  });

  it('keeps the toggle a fixed touch-size square', () => {
    const toggle = rulesFor('.theme-toggle').map((r) => r.body).join(' ');
    expect(toggle).toMatch(/width:\s*var\(--touch\)/);
    expect(toggle).toMatch(/height:\s*var\(--touch\)/);
  });
});

describe('bright fills are not overridden by the plain button fill', () => {
  // `.nb-button` sets a surface fill and is declared late in the file. A single-class rule above it
  // (same specificity) loses to it, which left dark text on a dark button (the Undo button, the slots).
  const nbButtonAt = css.indexOf('\n.nb-button {');
  const tsxFiles = readdirSync(new URL('.', import.meta.url))
    .filter((name) => name.endsWith('.tsx'))
    .map((name) => read(`./${name}`));
  const usedWithNbButton = (cls: string): boolean =>
    tsxFiles.some((src) =>
      src.split('\n').some((line) => {
        const tokens = line.split(/[\s"'`{}=<>]+/);
        return tokens.includes('nb-button') && tokens.includes(cls);
      }),
    );

  it('finds the plain button rule', () => {
    expect(nbButtonAt).toBeGreaterThan(0);
  });

  it('a single-class rule that uses --on-bright and sits above .nb-button is never used on a .nb-button', () => {
    const before = rules.filter((r) => css.indexOf(r.selector) < nbButtonAt);
    for (const rule of before) {
      if (!/color:\s*var\(--on-bright\)/.test(rule.body)) continue;
      for (const sel of rule.selector.split(',').map((s) => s.trim())) {
        const single = /^\.([a-z0-9_-]+)$/.exec(sel)?.[1];
        if (single === undefined) continue;
        expect(usedWithNbButton(single), `.${single} is overridden by .nb-button; write it as .nb-button.${single}`).toBe(false);
      }
    }
  });
});

describe('stylesheet structure', () => {
  it('has balanced braces', () => {
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect((stripped.match(/\{/g) ?? []).length).toBe((stripped.match(/\}/g) ?? []).length);
  });

  it('never starts an at-rule in the middle of a selector list (this once broke the production build)', () => {
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of stripped.matchAll(/@(?:media|supports|keyframes|container|font-face|import|layer)\b/g)) {
      const before = stripped.slice(0, match.index).trimEnd();
      const previous = before.slice(-1);
      expect(['', '}', '{', ';'], `"${match[0]}" follows "${before.slice(-40)}"`).toContain(previous);
    }
  });
});