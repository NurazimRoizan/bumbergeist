import { describe, expect, it } from 'vitest';
import { BUBBLE_GAP, insideSafeArea, NO_INSETS, overlaps, placeBubble, safeRect, spotlightRect } from './placement';
import type { Insets, Rect, Size } from './placement';

const phone: Size = { width: 360, height: 640 };
const desktop: Size = { width: 1366, height: 768 };
const bubble: Size = { width: 300, height: 120 };
const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });
const boxOf = (p: { x: number; y: number }, size: Size): Rect => ({ x: p.x, y: p.y, width: size.width, height: size.height });

describe('spotlightRect', () => {
  it('grows the anchor by the padding on every side', () => {
    expect(spotlightRect(rect(100, 200, 50, 40), 8, phone)).toEqual(rect(92, 192, 66, 56));
  });

  it('is cut to the viewport', () => {
    expect(spotlightRect(rect(0, 0, 360, 94), 8, phone)).toEqual(rect(0, 0, 360, 102));
    expect(spotlightRect(rect(300, 600, 100, 100), 8, phone)).toEqual(rect(292, 592, 68, 48));
  });

  it('keeps a zero-size anchor as a small box and never goes negative', () => {
    expect(spotlightRect(rect(50, 50, 0, 0), 8, phone)).toEqual(rect(42, 42, 16, 16));
    const off = spotlightRect(rect(500, 900, 10, 10), 4, phone); // wholly outside the screen
    expect(off.width).toBe(0);
    expect(off.height).toBe(0);
  });
});

describe('safeRect and insideSafeArea', () => {
  const notch: Insets = { top: 44, right: 0, bottom: 34, left: 0 };

  it('removes the insets from the viewport', () => {
    expect(safeRect(phone, notch)).toEqual(rect(0, 44, 360, 562));
    expect(safeRect({ width: 10, height: 10 }, { top: 8, right: 8, bottom: 8, left: 8 })).toEqual(rect(8, 8, 0, 0));
  });

  it('tells whether a rectangle is fully inside', () => {
    expect(insideSafeArea(rect(10, 60, 100, 100), phone, notch)).toBe(true);
    expect(insideSafeArea(rect(10, 20, 100, 100), phone, notch)).toBe(false); // under the notch
    expect(insideSafeArea(rect(300, 100, 100, 100), phone, notch)).toBe(false); // past the right edge
    expect(insideSafeArea(rect(10, 560, 100, 60), phone, notch)).toBe(false); // over the gesture bar
  });
});

describe('placeBubble', () => {
  it('prefers below the anchor, centered on it', () => {
    const anchor = rect(130, 100, 100, 60);
    const p = placeBubble(anchor, bubble, phone);
    expect(p.side).toBe('below');
    expect(p.y).toBe(160 + BUBBLE_GAP);
    expect(p.x).toBe(30); // centered on the anchor (x 180), which a 300 px bubble on a 360 px screen allows exactly
    expect(p.coversAnchor).toBe(false);
  });

  it('goes above first when asked to, and below when there is no room above', () => {
    const anchor = rect(100, 300, 100, 100);
    expect(placeBubble(anchor, bubble, phone, NO_INSETS, { prefer: 'above' }).side).toBe('above');
    expect(placeBubble(anchor, bubble, phone, NO_INSETS).side).toBe('below');
    const high = rect(100, 10, 100, 40); // no room above, so the preference gives way
    expect(placeBubble(high, bubble, phone, NO_INSETS, { prefer: 'above' }).side).toBe('below');
    expect(placeBubble(anchor, bubble, phone, NO_INSETS, { gap: 30, prefer: 'above' }).y).toBe(300 - 30 - bubble.height);
  });

  it('with a second spotlight, goes where it covers neither (the board and the spotted chip)', () => {
    // Phone: the chip sits in the board's top-left corner, so the only room is below the board.
    const arena = rect(0, 94, 360, 380);
    const chip = rect(10, 100, 190, 40);
    const p = placeBubble(chip, bubble, phone, NO_INSETS, { avoid: [arena] });
    const box = boxOf(p, bubble);
    expect(overlaps(box, arena)).toBe(false);
    expect(overlaps(box, chip)).toBe(false);
    expect(p.y).toBe(arena.y + arena.height + BUBBLE_GAP);
    // Wide (1366 x 768): the chip is in the header at the top right and the board fills the left: below the chip is clear.
    const wideArena = rect(0, 66, 866, 702);
    const wideChip = rect(960, 6, 230, 52);
    const w = placeBubble(wideChip, bubble, desktop, NO_INSETS, { avoid: [wideArena] });
    expect(overlaps(boxOf(w, bubble), wideArena)).toBe(false);
    expect(w.side).toBe('below');
    // No room anywhere: the old rule (below the anchor), so a bubble is always shown.
    const all = rect(0, 0, 360, 640);
    expect(placeBubble(chip, bubble, phone, NO_INSETS, { avoid: [all] }).side).toBe('below');
  });

  it('goes beside the board on a wide screen when above and below are taken (the tile bar on top)', () => {
    const arena = rect(0, 58, 874, 710);
    const bar = rect(298, 6, 660, 52);
    const tall: Size = { width: 340, height: 160 };
    const p = placeBubble(bar, tall, desktop, NO_INSETS, { avoid: [arena] });
    const box = boxOf(p, tall);
    expect(overlaps(box, arena)).toBe(false);
    expect(overlaps(box, bar)).toBe(false);
    expect(insideSafeArea(box, desktop, NO_INSETS)).toBe(true);
    expect(p.x).toBeGreaterThanOrEqual(874); // in the side panel, not over the board
  });

  it('on a phone with no clean room, covers as little of the board as it can and never the chip', () => {
    const arena = rect(0, 86, 360, 387); // the board's spotlight ends at 473
    const chip = rect(2, 90, 220, 48);
    const tall: Size = { width: 336, height: 160 };
    const p = placeBubble(chip, tall, phone, { top: 8, right: 8, bottom: 8, left: 8 }, { avoid: [arena] });
    const box = boxOf(p, tall);
    expect(overlaps(box, chip)).toBe(false);
    expect(p.y + tall.height).toBe(632); // pinned to the bottom of the safe area
    expect(Math.max(0, 473 - p.y)).toBeLessThanOrEqual(1); // at most a pixel over the board's ring
  });

  it('goes above when there is no room below (the Play button in the control bar)', () => {
    const play = rect(24, 560, 312, 56);
    const p = placeBubble(play, bubble, phone);
    expect(p.side).toBe('above');
    expect(p.y).toBe(play.y - BUBBLE_GAP - bubble.height);
    expect(overlaps(boxOf(p, bubble), play)).toBe(false);
  });

  it('is centered in the safe area when there is no anchor', () => {
    const p = placeBubble(null, bubble, phone);
    expect(p).toEqual({ x: 30, y: 260, side: 'center', coversAnchor: false });
  });

  it('falls back to the center, and says so, when the anchor leaves no room above or below', () => {
    const arena = rect(0, 94, 360, 420);
    const tall = placeBubble(arena, { width: 300, height: 200 }, phone);
    expect(tall.side).toBe('center');
    expect(tall.coversAnchor).toBe(true);
  });

  it('keeps the bubble inside the safe area when the anchor is at a screen edge', () => {
    const left = placeBubble(rect(0, 100, 40, 40), bubble, phone);
    expect(left.x).toBe(0);
    const rightEdge = placeBubble(rect(320, 100, 40, 40), bubble, phone);
    expect(rightEdge.x).toBe(60);
  });

  it('respects the insets: not under a notch, not over a gesture bar', () => {
    const insets: Insets = { top: 44, right: 0, bottom: 34, left: 0 };
    const high = placeBubble(rect(100, 0, 100, 40), bubble, phone, insets);
    expect(insideSafeArea(boxOf(high, bubble), phone, insets)).toBe(true);
    const low = placeBubble(rect(24, 540, 312, 56), bubble, phone, insets);
    expect(low.side).toBe('above');
    expect(insideSafeArea(boxOf(low, bubble), phone, insets)).toBe(true);
  });

  it('puts a bubble bigger than the safe area at its top-left corner, with no NaN', () => {
    const p = placeBubble(rect(10, 10, 20, 20), { width: 500, height: 900 }, phone, NO_INSETS);
    expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    expect(p.x).toBe(0);
    expect(p.y).toBe(0);
  });

  it('never overlaps the anchor unless it says it covers it, and stays in the safe area, on a grid of anchors', () => {
    const insets: Insets = { top: 24, right: 0, bottom: 16, left: 0 };
    for (const viewport of [phone, desktop, { width: 375, height: 667 }]) {
      for (let x = 0; x < viewport.width; x += 53) {
        for (let y = 0; y < viewport.height; y += 47) {
          for (const [w, h] of [[40, 40], [200, 60], [viewport.width, 90], [120, 300]] as const) {
            const anchor = rect(x, y, Math.min(w, viewport.width - x), Math.min(h, viewport.height - y));
            const p = placeBubble(anchor, bubble, viewport, insets);
            const box = boxOf(p, bubble);
            const where = `${viewport.width}x${viewport.height} anchor ${JSON.stringify(anchor)}`;
            expect(insideSafeArea(box, viewport, insets), where).toBe(true);
            if (p.side !== 'center') expect(overlaps(box, anchor), where).toBe(false);
            else expect(p.coversAnchor, where).toBe(overlaps(box, anchor));
          }
        }
      }
    }
  });
});

describe('overlaps', () => {
  it('ignores rectangles that only touch', () => {
    expect(overlaps(rect(0, 0, 10, 10), rect(10, 0, 10, 10))).toBe(false);
    expect(overlaps(rect(0, 0, 10, 10), rect(9, 9, 10, 10))).toBe(true);
  });
});