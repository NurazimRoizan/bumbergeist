/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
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
    expect(caption.some((r) => /min-height:\s*2\.6em/.test(r.body))).toBe(true);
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


