import { describe, expect, it } from 'vitest';
import { insertAt, moveToIndex } from '../../store/beltModel';
import {
  DRAG_THRESHOLD_PX,
  exceedsThreshold,
  nearestSlot,
  previewLayout,
  resolveDrop,
  resolveDropSticky,
} from './dragModel';
import type { DropGeometry, Rect } from './dragModel';

const SIZE = 60;
const GAP = 10;

const row = (): Rect[] =>
  Array.from({ length: 6 }, (_, i) => ({ left: i * (SIZE + GAP), top: 0, width: SIZE, height: SIZE }));

/** Two rows of three, as on a narrow phone. */
const grid = (): Rect[] =>
  Array.from({ length: 6 }, (_, i) => ({
    left: (i % 3) * (SIZE + GAP),
    top: Math.floor(i / 3) * (SIZE + GAP),
    width: SIZE,
    height: SIZE,
  }));

const centerOfSlot = (rects: Rect[], i: number) => {
  const r = rects[i]!;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

const geo = (rects: Rect[], filled: number, trash: Rect | null = null): DropGeometry => ({
  slotRects: rects,
  filled,
  trash,
});

const OPEN = { canAdd: true, canRemove: true };

describe('exceedsThreshold', () => {
  it('is false at or below the threshold and true above it', () => {
    const start = { x: 100, y: 100 };
    expect(exceedsThreshold(start, { x: 100, y: 100 })).toBe(false);
    expect(exceedsThreshold(start, { x: 100 + DRAG_THRESHOLD_PX, y: 100 })).toBe(false);
    expect(exceedsThreshold(start, { x: 100 + DRAG_THRESHOLD_PX + 1, y: 100 })).toBe(true);
    expect(exceedsThreshold(start, { x: 106, y: 106 })).toBe(true); // diagonal, about 8.5
  });
});

describe('nearestSlot', () => {
  it('finds the closest slot in a row', () => {
    const rects = row();
    expect(nearestSlot(centerOfSlot(rects, 3), rects)).toBe(3);
    expect(nearestSlot({ x: 1, y: 1 }, rects)).toBe(0);
  });

  it('works for a two-row grid', () => {
    const rects = grid();
    expect(nearestSlot(centerOfSlot(rects, 4), rects)).toBe(4);
    expect(nearestSlot({ x: 5, y: SIZE + GAP + 5 }, rects)).toBe(3);
  });

  it('returns -1 without rects', () => {
    expect(nearestSlot({ x: 0, y: 0 }, [])).toBe(-1);
  });
});

describe('resolveDrop: reorder a slot', () => {
  const rects = row();

  it('moves to the nearest other slot', () => {
    expect(resolveDrop({ kind: 'SLOT', index: 0 }, centerOfSlot(rects, 2), geo(rects, 4), OPEN)).toEqual({
      kind: 'MOVE',
      from: 0,
      to: 2,
    });
  });

  it('does nothing when dropped on its own slot', () => {
    expect(resolveDrop({ kind: 'SLOT', index: 1 }, centerOfSlot(rects, 1), geo(rects, 4), OPEN)).toEqual({ kind: 'NONE' });
  });

  it('cannot move onto an empty slot (clamps to the last filled one)', () => {
    expect(resolveDrop({ kind: 'SLOT', index: 0 }, centerOfSlot(rects, 5), geo(rects, 3), OPEN)).toEqual({
      kind: 'NONE',
    }); // too far from the last filled slot
    expect(resolveDrop({ kind: 'SLOT', index: 0 }, centerOfSlot(rects, 3), geo(rects, 3), OPEN)).toEqual({
      kind: 'MOVE',
      from: 0,
      to: 2,
    });
  });

  it('does nothing when dropped far from every slot', () => {
    expect(resolveDrop({ kind: 'SLOT', index: 0 }, { x: 200, y: 500 }, geo(rects, 4), OPEN)).toEqual({ kind: 'NONE' });
  });

  it('works on a two-row grid', () => {
    const g = grid();
    expect(resolveDrop({ kind: 'SLOT', index: 0 }, centerOfSlot(g, 4), geo(g, 6), OPEN)).toEqual({
      kind: 'MOVE',
      from: 0,
      to: 4,
    });
  });
});

describe('resolveDrop: trash', () => {
  const rects = row();
  const trash: Rect = { left: 450, top: 0, width: 60, height: 60 };
  const inTrash = { x: 480, y: 30 };

  it('removes when allowed', () => {
    expect(resolveDrop({ kind: 'SLOT', index: 2 }, inTrash, geo(rects, 4, trash), OPEN)).toEqual({
      kind: 'TRASH',
      index: 2,
    });
  });

  it('does nothing when the belt is at its minimum', () => {
    expect(resolveDrop({ kind: 'SLOT', index: 2 }, inTrash, geo(rects, 2, trash), { canAdd: true, canRemove: false })).toEqual({
      kind: 'NONE',
    });
  });

  it('ignores the trash when it is not shown', () => {
    expect(resolveDrop({ kind: 'SLOT', index: 2 }, inTrash, geo(rects, 4, null), OPEN).kind).not.toBe('TRASH');
  });
});

describe('resolveDrop: insert from the toybox', () => {
  const rects = row();
  const source = { kind: 'STICKER', type: 'PEEK_FAR' } as const;

  it('inserts at the slot it lands on', () => {
    expect(resolveDrop(source, centerOfSlot(rects, 1), geo(rects, 4), OPEN)).toEqual({
      kind: 'INSERT',
      at: 1,
      type: 'PEEK_FAR',
    });
  });

  it('appends when dropped on the first empty slot', () => {
    expect(resolveDrop(source, centerOfSlot(rects, 4), geo(rects, 4), OPEN)).toEqual({
      kind: 'INSERT',
      at: 4,
      type: 'PEEK_FAR',
    });
  });

  it('treats a drop further along the empty slots as an append', () => {
    expect(resolveDrop(source, centerOfSlot(rects, 5), geo(rects, 4), OPEN)).toEqual({
      kind: 'INSERT',
      at: 4,
      type: 'PEEK_FAR',
    });
  });

  it('does nothing when the belt is full', () => {
    expect(resolveDrop(source, centerOfSlot(rects, 2), geo(rects, 6), { canAdd: false, canRemove: true })).toEqual({
      kind: 'NONE',
    });
  });

  it('does nothing when dropped far from the belt', () => {
    expect(resolveDrop(source, { x: 100, y: 600 }, geo(rects, 3), OPEN)).toEqual({ kind: 'NONE' });
  });
});

describe('previewLayout', () => {
  it('reorder forward: the dragged sticker leaves, the ones in between slide back, a gap opens at the target', () => {
    const p = previewLayout({ kind: 'SLOT', index: 0 }, { kind: 'MOVE', from: 0, to: 2 }, 4);
    expect(p.positions).toEqual([2, 0, 1, 3]); // item 0 goes to 2; items 1 and 2 shift to 0 and 1
    expect(p.gap).toBe(2);
    expect(p.hidden).toBe(0);
  });

  it('reorder backward: the ones in between slide forward', () => {
    const p = previewLayout({ kind: 'SLOT', index: 3 }, { kind: 'MOVE', from: 3, to: 1 }, 4);
    expect(p.positions).toEqual([0, 2, 3, 1]);
    expect(p.gap).toBe(1);
  });

  it('matches the real edit (moveToIndex) for every move on a full belt', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f'];
    for (let from = 0; from < 6; from++) {
      for (let to = 0; to < 6; to++) {
        if (from === to) continue;
        const p = previewLayout({ kind: 'SLOT', index: from }, { kind: 'MOVE', from, to }, 6);
        const shown = new Array<string>(6);
        items.forEach((item, i) => {
          shown[p.positions[i] ?? -1] = item;
        });
        expect(shown).toEqual(moveToIndex(items, from, to));
      }
    }
  });

  it('insert from the toybox: stickers from the target on slide right, with a gap at the target', () => {
    const p = previewLayout({ kind: 'STICKER', type: 'PEEK_FAR' }, { kind: 'INSERT', at: 1, type: 'PEEK_FAR' }, 3);
    expect(p.positions).toEqual([0, 2, 3]);
    expect(p.gap).toBe(1);
    expect(p.hidden).toBeNull();
  });

  it('matches the real edit (insertAt) for every insert position', () => {
    const items = ['a', 'b', 'c', 'd'];
    for (let at = 0; at <= 4; at++) {
      const p = previewLayout({ kind: 'STICKER', type: 'PEEK_FAR' }, { kind: 'INSERT', at, type: 'PEEK_FAR' }, 4);
      const shown = new Array<string>(5).fill('NEW');
      items.forEach((item, i) => {
        shown[p.positions[i] ?? -1] = item;
      });
      expect(shown).toEqual(insertAt(items, at, 'NEW'));
      expect(p.gap).toBe(at);
    }
  });

  it('over the trash: the gap closes, later stickers slide left, no gap marker', () => {
    const p = previewLayout({ kind: 'SLOT', index: 1 }, { kind: 'TRASH', index: 1 }, 4);
    expect(p.positions).toEqual([0, 1, 1, 2]); // item 1 is hidden; items 2 and 3 take positions 1 and 2
    expect(p.gap).toBeNull();
    expect(p.hidden).toBe(1);
  });

  it('with no valid target the belt stays put and the dragged one shows its home', () => {
    const slot = previewLayout({ kind: 'SLOT', index: 2 }, { kind: 'NONE' }, 4);
    expect(slot.positions).toEqual([0, 1, 2, 3]);
    expect(slot.gap).toBe(2);
    expect(slot.hidden).toBe(2);
    const sticker = previewLayout({ kind: 'STICKER', type: 'PEEK_FAR' }, { kind: 'NONE' }, 4);
    expect(sticker.positions).toEqual([0, 1, 2, 3]);
    expect(sticker.gap).toBeNull();
  });
});

describe('resolveDropSticky', () => {
  const rects = row();
  const g = geo(rects, 4);
  const source = { kind: 'SLOT', index: 0 } as const;
  const atSlot = (i: number, dx = 0) => ({ x: centerOfSlot(rects, i).x + dx, y: centerOfSlot(rects, i).y });

  it('behaves like resolveDrop without a previous result', () => {
    expect(resolveDropSticky(source, atSlot(2), g, OPEN, null)).toEqual(resolveDrop(source, atSlot(2), g, OPEN));
  });

  it('keeps the previous target near the edge between two slots', () => {
    const previous = { kind: 'MOVE', from: 0, to: 1 } as const;
    // Just past the midpoint towards slot 2: plain resolveDrop would already say slot 2.
    const nearEdge = atSlot(1, SIZE / 2 + GAP / 2 + 2);
    expect(resolveDrop(source, nearEdge, g, OPEN)).toEqual({ kind: 'MOVE', from: 0, to: 2 });
    expect(resolveDropSticky(source, nearEdge, g, OPEN, previous)).toEqual(previous);
  });

  it('switches once the pointer is clearly closer to the new target', () => {
    const previous = { kind: 'MOVE', from: 0, to: 1 } as const;
    expect(resolveDropSticky(source, atSlot(2), g, OPEN, previous)).toEqual({ kind: 'MOVE', from: 0, to: 2 });
  });

  it('does not stick across different kinds of result', () => {
    const previous = { kind: 'MOVE', from: 0, to: 1 } as const;
    expect(resolveDropSticky(source, { x: 200, y: 500 }, g, OPEN, previous)).toEqual({ kind: 'NONE' });
  });
});
