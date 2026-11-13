import { describe, expect, it } from 'vitest';
import { createDragStore } from './dragStore';

const ghost = { emoji: 'x', category: 'see', width: 60, height: 60 } as const;
const base = { ghost, trashRect: null, canRemove: true, slotRects: [], filled: 3 } as const;

describe('drag store', () => {
  it('starts idle', () => {
    const s = createDragStore().getState();
    expect(s.active).toBeNull();
    expect(s.result).toEqual({ kind: 'NONE' });
  });

  it('begins, tracks the drop result, and ends back to idle', () => {
    const store = createDragStore();
    store.getState().begin({ ...base, active: { kind: 'SLOT', index: 1 } });
    expect(store.getState().active).toEqual({ kind: 'SLOT', index: 1 });
    store.getState().setResult({ kind: 'MOVE', from: 1, to: 2 });
    expect(store.getState().result).toEqual({ kind: 'MOVE', from: 1, to: 2 });
    store.getState().end();
    expect(store.getState()).toMatchObject({ active: null, ghost: null, result: { kind: 'NONE' }, filled: 0 });
  });

  it('keeps the same result object when nothing changed (no needless re-render)', () => {
    const store = createDragStore();
    store.getState().begin({ ...base, active: { kind: 'SLOT', index: 0 } });
    store.getState().setResult({ kind: 'MOVE', from: 0, to: 1 });
    const first = store.getState().result;
    store.getState().setResult({ kind: 'MOVE', from: 0, to: 1 });
    expect(store.getState().result).toBe(first);
  });

  it('a new drag starts with a clean result', () => {
    const store = createDragStore();
    store.getState().begin({ ...base, active: { kind: 'SLOT', index: 0 } });
    store.getState().setResult({ kind: 'MOVE', from: 0, to: 2 });
    store.getState().begin({ ...base, active: { kind: 'STICKER', type: 'PEEK_HOP' }, canRemove: false });
    expect(store.getState().result).toEqual({ kind: 'NONE' });
    expect(store.getState().canRemove).toBe(false);
  });
});
