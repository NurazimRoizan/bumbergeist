import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STICKER_TYPES } from '../core';
import { KNOWN_ANCHORS, LESSON_1_STEPS } from './tutorialScript';

/**
 * A contract between the tutorial's anchors and the UI (tutorial requirements 2.6 and 6.2): every anchor a script can
 * use must be put on an element by some component, so a renamed or removed `data-tour` fails here and not in front of
 * a child. The attributes only mark elements; they change no behavior.
 */

const UI_DIR = join(__dirname, '..', 'ui');

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return name.endsWith('.tsx') && !name.endsWith('.test.tsx') ? [path] : [];
  });

const source = sourceFiles(UI_DIR)
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n');

/** The literal or template that names an anchor in the UI source. */
const NAMES: Readonly<Record<string, RegExp>> = {
  territory: /data-tour="territory"/,
  arena: /data-tour="arena"/,
  belt: /data-tour="belt"/,
  direction: /tour="direction"/,
  play: /tour="play"/,
  'lock-chip': /data-tour="lock-chip"/,
};

describe('data-tour anchors in the UI', () => {
  it('has every fixed anchor', () => {
    for (const [anchor, pattern] of Object.entries(NAMES)) expect(source, anchor).toMatch(pattern);
  });

  it('has the slot anchors on filled and empty slots, and a card anchor per sticker', () => {
    expect(source).toMatch(/data-tour=\{`slot-\$\{index \+ 1\}`\}/); // filled slots (Slot.tsx)
    expect(source).toMatch(/data-tour=\{`slot-\$\{slot\.position\}`\}/); // empty slots (Belt.tsx)
    expect(source).toMatch(/data-tour=\{`card-\$\{type\}`\}/); // sticker cards
    for (const type of STICKER_TYPES) expect(KNOWN_ANCHORS).toContain(`card-${type}`);
  });

  it('covers every anchor lesson 1 uses', () => {
    for (const step of LESSON_1_STEPS) {
      if (step.anchor === 'none') continue;
      const family = step.anchor.startsWith('slot-') ? /data-tour=\{`slot-/ : NAMES[step.anchor];
      expect(family, step.anchor).toBeDefined();
      expect(source, step.anchor).toMatch(family as RegExp);
    }
  });

  it('uses only names the tutorial knows', () => {
    const used = [...source.matchAll(/data-tour="([a-z-]+)"/g)].map((m) => m[1] ?? '');
    for (const name of used) expect(KNOWN_ANCHORS as readonly string[], name).toContain(name);
  });
});
