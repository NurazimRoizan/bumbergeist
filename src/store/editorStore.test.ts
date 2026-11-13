import { describe, expect, it } from 'vitest';
import { createEditorStore, undoActive, validSelectionIndex } from './editorStore';
import { captureFacing } from './undoModel';

describe('editor store', () => {
  it('selects and clears', () => {
    const store = createEditorStore();
    store.getState().select({ index: 2, matchId: 1, species: 'PLAYER' });
    expect(store.getState().selection).toEqual({ index: 2, matchId: 1, species: 'PLAYER' });
    store.getState().clearSelection();
    expect(store.getState().selection).toBeNull();
  });

  it('bumps the wobble token only when asked', () => {
    const store = createEditorStore();
    const sel = { index: 0, matchId: 0, species: 'PLAYER' } as const;
    store.getState().select(sel, { wobble: true });
    expect(store.getState().wobbleToken).toBe(1);
    store.getState().select(sel); // an edit of the selected slot: no new wobble
    expect(store.getState().wobbleToken).toBe(1);
    store.getState().select(sel, { wobble: true });
    expect(store.getState().wobbleToken).toBe(2);
    expect(store.getState().wobbleSlot).toBe(0);
    store.getState().select({ ...sel, index: 1 }); // moved without a new wobble
    expect(store.getState().wobbleSlot).toBeNull();
  });

  it('keeps caption and notice', () => {
    const store = createEditorStore();
    store.getState().setCaption('PEEK_HOP');
    store.getState().showNotice('Belt is full');
    expect(store.getState().captionType).toBe('PEEK_HOP');
    expect(store.getState().notice).toBe('Belt is full');
    store.getState().clearNotice();
    expect(store.getState().notice).toBeNull();
  });

  it('merges undo entries of the same kind', () => {
    const store = createEditorStore();
    store.getState().pushUndo(captureFacing('PLAYER', 'LEFT', 0), 0);
    store.getState().pushUndo(captureFacing('PLAYER', 'UP', 100), 100);
    expect(store.getState().undo).toMatchObject({ kind: 'FACING', previous: 'LEFT' });
    store.getState().clearUndo();
    expect(store.getState().undo).toBeNull();
  });
});

describe('validSelectionIndex', () => {
  const sel = { index: 2, matchId: 5, species: 'PLAYER' } as const;

  it('accepts a selection from this match, species and a valid slot', () => {
    expect(validSelectionIndex(sel, 5, 'PLAYER', 3)).toBe(2);
  });

  it('drops it after a new match, another species or a shorter belt', () => {
    expect(validSelectionIndex(sel, 6, 'PLAYER', 3)).toBeNull();
    expect(validSelectionIndex(sel, 5, 'ENEMY', 3)).toBeNull();
    expect(validSelectionIndex(sel, 5, 'PLAYER', 2)).toBeNull();
    expect(validSelectionIndex(null, 5, 'PLAYER', 3)).toBeNull();
  });
});

describe('undoActive', () => {
  it('is false for null and expired entries', () => {
    const entry = captureFacing('PLAYER', 'LEFT', 0);
    expect(undoActive(null, 0)).toBe(false);
    expect(undoActive(entry, 1)).toBe(true);
    expect(undoActive(entry, 999999)).toBe(false);
  });
});

