import { describe, expect, it } from 'vitest';
import type { BeltEntry } from '../core';
import {
  captureBelt,
  captureFacing,
  capturePatience,
  coalesce,
  isExpired,
  UNDO_WINDOW_MS,
} from './undoModel';

const belt = (...types: BeltEntry['type'][]): BeltEntry[] => types.map((type) => ({ type, direction: 'RIGHT' }));

describe('capture', () => {
  it('copies the previous belt and sets the expiry', () => {
    const source = belt('PEEK_HOP', 'BONK_HAMMER');
    const entry = captureBelt('PLAYER', source, 1000);
    source.push({ type: 'CLONE_EGG', direction: 'UP' });
    expect(entry).toEqual({ kind: 'BELT', species: 'PLAYER', previous: belt('PEEK_HOP', 'BONK_HAMMER'), expiresAt: 1000 + UNDO_WINDOW_MS });
  });

  it('captures facing and patience', () => {
    expect(captureFacing('ENEMY', 'DOWN', 0)).toMatchObject({ kind: 'FACING', previous: 'DOWN' });
    expect(capturePatience('ENEMY', 8, 0)).toMatchObject({ kind: 'PATIENCE', previous: 8 });
  });
});

describe('isExpired', () => {
  it('expires exactly at the window end', () => {
    const entry = captureFacing('PLAYER', 'LEFT', 0);
    expect(isExpired(entry, UNDO_WINDOW_MS - 1)).toBe(false);
    expect(isExpired(entry, UNDO_WINDOW_MS)).toBe(true);
  });
});

describe('coalesce', () => {
  it('returns the new entry when there is nothing active', () => {
    const next = captureFacing('PLAYER', 'LEFT', 0);
    expect(coalesce(null, next, 0)).toBe(next);
  });

  it('keeps the original previous value for the same kind and species, with the new expiry', () => {
    const first = captureFacing('PLAYER', 'LEFT', 0);
    const second = captureFacing('PLAYER', 'UP', 2000); // the facing was UP when the second tap happened
    const merged = coalesce(first, second, 2000);
    expect(merged).toMatchObject({ kind: 'FACING', previous: 'LEFT', expiresAt: 2000 + UNDO_WINDOW_MS });
  });

  it('keeps the first belt across several belt edits', () => {
    const original = belt('PEEK_HOP', 'BONK_HAMMER');
    const first = captureBelt('PLAYER', original, 0);
    const second = captureBelt('PLAYER', belt('PEEK_FAR', 'BONK_HAMMER'), 100);
    const merged = coalesce(first, second, 100);
    expect(merged).toMatchObject({ kind: 'BELT', previous: original });
  });

  it('replaces the entry when the kind or the species differs', () => {
    const first = captureFacing('PLAYER', 'LEFT', 0);
    const otherKind = capturePatience('PLAYER', 8, 10);
    const otherSpecies = captureFacing('ENEMY', 'LEFT', 10);
    expect(coalesce(first, otherKind, 10)).toBe(otherKind);
    expect(coalesce(first, otherSpecies, 10)).toBe(otherSpecies);
  });

  it('replaces an expired entry', () => {
    const first = captureFacing('PLAYER', 'LEFT', 0);
    const next = captureFacing('PLAYER', 'UP', UNDO_WINDOW_MS + 1);
    expect(coalesce(first, next, UNDO_WINDOW_MS + 1)).toBe(next);
  });
});
