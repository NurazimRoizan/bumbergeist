import { describe, expect, it } from 'vitest';
import { STICKER_TYPES } from '../core';
import type { BeltEntry, SimulationState, StickerType } from '../core';
import {
  buildSlots,
  canAddSticker,
  canRemoveSticker,
  appendSticker,
  critterSizeText,
  entriesOfTypes,
  hasHammer,
  moveSticker,
  insertAt,
  moveToIndex,
  nextLevelId,
  nextSlotIndex,
  parseBeltKey,
  removeAt,
  setDirectionAt,
  SLOT_COUNT,
  toBeltKey,
} from './beltModel';
import { createClock } from './clock';
import { createGameStore } from './useGameStore';

const fresh = () => createGameStore(createClock());

describe('buildSlots', () => {
  it('always returns 6 numbered slots, filled from the left', () => {
    for (const types of [
      ['PEEK_HOP', 'BONK_HAMMER'],
      ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'],
      ['PEEK_HOP', 'PEEK_FAR', 'PEEK_SPIN', 'BONK_HAMMER', 'CLONE_EGG', 'SHELL_HIDE'],
    ] satisfies StickerType[][]) {
      const slots = buildSlots(entriesOfTypes(types));
      expect(slots).toHaveLength(SLOT_COUNT);
      expect(slots.map((s) => s.position)).toEqual([1, 2, 3, 4, 5, 6]);
      expect(slots.filter((s) => s.type !== null).map((s) => s.type)).toEqual(types);
      slots.slice(types.length).forEach((s) => expect(s.type).toBeNull());
    }
  });

  it('keeps duplicates', () => {
    const slots = buildSlots(entriesOfTypes(['PEEK_HOP', 'PEEK_HOP', 'CLONE_EGG']));
    expect(slots[0]?.type).toBe('PEEK_HOP');
    expect(slots[1]?.type).toBe('PEEK_HOP');
  });
});

describe('add / remove limits', () => {
  it('allows adding below 6 and not at 6', () => {
    expect(canAddSticker(2)).toBe(true);
    expect(canAddSticker(5)).toBe(true);
    expect(canAddSticker(6)).toBe(false);
  });

  it('allows removing above 2 and not at 2', () => {
    expect(canRemoveSticker(3)).toBe(true);
    expect(canRemoveSticker(6)).toBe(true);
    expect(canRemoveSticker(2)).toBe(false);
  });
});

describe('critterSizeText', () => {
  it('formats the tile count', () => {
    expect(critterSizeText(1)).toBe('Critter Size: 1 Tile');
    expect(critterSizeText(2)).toBe('Critter Size: 2 Tiles');
    expect(critterSizeText(6)).toBe('Critter Size: 6 Tiles');
  });
});

describe('hasHammer', () => {
  it('detects the hammer', () => {
    expect(hasHammer(entriesOfTypes(['PEEK_HOP', 'BONK_HAMMER']))).toBe(true);
    expect(hasHammer(entriesOfTypes(['PEEK_HOP', 'CLONE_EGG']))).toBe(false);
  });
});

// The restart warning was removed with the kid-friendly UI revamp (edits apply at once, with Undo).
describe('insertAt', () => {
  it('inserts in the middle, at the ends, and clamps out-of-range indexes', () => {
    expect(insertAt(['a', 'b', 'c'], 1, 'x')).toEqual(['a', 'x', 'b', 'c']);
    expect(insertAt(['a', 'b'], 0, 'x')).toEqual(['x', 'a', 'b']);
    expect(insertAt(['a', 'b'], 2, 'x')).toEqual(['a', 'b', 'x']);
    expect(insertAt(['a', 'b'], 99, 'x')).toEqual(['a', 'b', 'x']);
    expect(insertAt(['a', 'b'], -3, 'x')).toEqual(['x', 'a', 'b']);
  });

  it('does not change the input', () => {
    const items = ['a', 'b'];
    insertAt(items, 1, 'x');
    expect(items).toEqual(['a', 'b']);
  });
});

describe('moveToIndex', () => {
  it('moves forward and backward so the item ends at the target index', () => {
    expect(moveToIndex(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveToIndex(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(moveToIndex(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
  });

  it('returns an unchanged copy for equal or invalid indexes', () => {
    const items = ['a', 'b', 'c'];
    expect(moveToIndex(items, 1, 1)).toEqual(items);
    expect(moveToIndex(items, -1, 1)).toEqual(items);
    expect(moveToIndex(items, 0, 3)).toEqual(items);
    expect(moveToIndex(items, 0.5, 1)).toEqual(items);
    expect(moveToIndex(items, 1, 1)).not.toBe(items);
  });
});

describe('nextLevelId', () => {
  it('walks L1 to L4 and then stops; the sandbox has no next level', () => {
    expect(nextLevelId('L1')).toBe('L2');
    expect(nextLevelId('L2')).toBe('L3');
    expect(nextLevelId('L3')).toBe('L4');
    expect(nextLevelId('L4')).toBeNull();
    expect(nextLevelId('CUSTOM')).toBeNull();
  });
});
describe('belt key', () => {
  it('writes directional stickers with their direction and the others without', () => {
    const belt: BeltEntry[] = [
      { type: 'PEEK_HOP', direction: 'DOWN' },
      { type: 'BONK_HAMMER', direction: 'UP' },
      { type: 'CLONE_EGG', direction: 'LEFT' },
    ];
    expect(toBeltKey(belt)).toBe('PEEK_HOP:DOWN,BONK_HAMMER,CLONE_EGG:LEFT');
  });

  it('round-trips every belt, including duplicates with different directions', () => {
    const belt: BeltEntry[] = [
      { type: 'PEEK_HOP', direction: 'RIGHT' },
      { type: 'PEEK_HOP', direction: 'UP' },
      { type: 'BONK_HAMMER', direction: 'UP' },
      { type: 'BOOT_SLIDE', direction: 'DOWN' },
    ];
    expect(parseBeltKey(toBeltKey(belt))).toEqual(belt);
    for (const type of STICKER_TYPES) {
      const single = entriesOfTypes([type]);
      expect(parseBeltKey(toBeltKey(single))).toEqual(single);
    }
  });

  it('parses an empty key to an empty belt and drops unknown parts', () => {
    expect(parseBeltKey('')).toEqual([]);
    expect(parseBeltKey('PEEK_HOP:UP,NOPE:DOWN,CLONE_EGG:LEFT')).toEqual([
      { type: 'PEEK_HOP', direction: 'UP' },
      { type: 'CLONE_EGG', direction: 'LEFT' },
    ]);
  });

  it('falls back to the default direction when it is missing or invalid, and ignores one on direction-free stickers', () => {
    expect(parseBeltKey('PEEK_HOP,CLONE_EGG:SIDEWAYS,BOOT_SLIDE')).toEqual([
      { type: 'PEEK_HOP', direction: 'RIGHT' },
      { type: 'CLONE_EGG', direction: 'RIGHT' },
      { type: 'BOOT_SLIDE', direction: 'LEFT' },
    ]);
    expect(parseBeltKey('BONK_HAMMER:DOWN')).toEqual([{ type: 'BONK_HAMMER', direction: 'UP' }]);
  });
});

describe('setDirectionAt', () => {
  const belt: BeltEntry[] = entriesOfTypes(['PEEK_HOP', 'BONK_HAMMER', 'BOOT_SLIDE']);

  it('changes the direction of a directional slot without mutating the input', () => {
    const next = setDirectionAt(belt, 0, 'DOWN');
    expect(next[0]).toEqual({ type: 'PEEK_HOP', direction: 'DOWN' });
    expect(belt[0]?.direction).toBe('RIGHT');
    expect(next[2]).toEqual(belt[2]);
  });

  it('leaves direction-free slots and out-of-range indices unchanged', () => {
    expect(setDirectionAt(belt, 1, 'LEFT')).toEqual(belt);
    expect(setDirectionAt(belt, 9, 'LEFT')).toEqual(belt);
    expect(setDirectionAt(belt, -1, 'LEFT')).toEqual(belt);
  });

  it('shows the direction in the slot model only for directional stickers', () => {
    const slots = buildSlots(setDirectionAt(belt, 2, 'UP'));
    expect(slots[0]?.direction).toBe('RIGHT');
    expect(slots[1]?.direction).toBeNull();
    expect(slots[2]?.direction).toBe('UP');
    expect(slots[3]?.direction).toBeNull();
  });
});
describe('nextSlotIndex', () => {
  it('points at slot 0 in a fresh match', () => {
    expect(nextSlotIndex(fresh().getState().sim)).toBe(0);
  });

  it('follows the Player Critter pc as the match advances, always inside the belt', () => {
    const store = fresh();
    const seen = new Set<number>();
    for (let i = 0; i < 300; i++) {
      store.getState().step();
      const { sim } = store.getState();
      const slot = nextSlotIndex(sim);
      if (slot !== null) {
        expect(slot).toBeLessThan(sim.species.PLAYER.belt.length);
        seen.add(slot);
      }
      if (sim.winner !== null) break;
    }
    expect(seen.size).toBeGreaterThan(1); // it moves through the belt
  });

  it('uses the first Player Critter in the queue even when an Enemy acts first', () => {
    const base = fresh().getState().sim;
    const sim: SimulationState = structuredClone(base);
    sim.turnQueue = ['E-0', 'P-0'];
    const player = sim.critters['P-0'];
    if (!player) throw new Error('missing P-0');
    player.pc = 2;
    expect(nextSlotIndex(sim)).toBe(2);
  });

  it('returns null when no Player Critter is queued', () => {
    const sim: SimulationState = structuredClone(fresh().getState().sim);
    sim.turnQueue = ['E-0'];
    expect(nextSlotIndex(sim)).toBeNull();
  });
});

describe('moveSticker', () => {
  const belt: StickerType[] = ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'];

  it('swaps with the right neighbor and with the left neighbor', () => {
    expect(moveSticker(belt, 0, 1)).toEqual(['BONK_HAMMER', 'PEEK_HOP', 'CLONE_EGG']);
    expect(moveSticker(belt, 2, 1)).toEqual(['PEEK_HOP', 'CLONE_EGG', 'BONK_HAMMER']);
  });

  it('returns an unchanged copy at the bounds and for out-of-range or non-adjacent requests', () => {
    for (const [from, to] of [[0, -1], [2, 3], [-1, 0], [5, 6], [0, 2], [1, 1], [0.5, 1.5]] as const) {
      const result = moveSticker(belt, from, to);
      expect(result).toEqual(belt);
      expect(result).not.toBe(belt);
    }
  });

  it('never mutates the input and keeps length and contents', () => {
    const copy = [...belt];
    const moved = moveSticker(belt, 1, 2);
    expect(belt).toEqual(copy);
    expect([...moved].sort()).toEqual([...belt].sort());
  });

  it('handles duplicates', () => {
    expect(moveSticker(['PEEK_HOP', 'PEEK_HOP', 'CLONE_EGG'], 1, 2)).toEqual(['PEEK_HOP', 'CLONE_EGG', 'PEEK_HOP']);
  });
});

describe('appendSticker / removeAt', () => {
  it('append adds at the end without mutating', () => {
    const belt: StickerType[] = ['PEEK_HOP', 'BONK_HAMMER'];
    expect(appendSticker(belt, 'CLONE_EGG')).toEqual(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG']);
    expect(belt).toHaveLength(2);
  });

  it('removeAt drops one index, ignores out of range, and does not mutate', () => {
    const belt: StickerType[] = ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'];
    expect(removeAt(belt, 1)).toEqual(['PEEK_HOP', 'CLONE_EGG']);
    expect(removeAt(belt, 9)).toEqual(belt);
    expect(belt).toHaveLength(3);
  });
});

describe('nextSlotIndex for the Enemy', () => {
  it('reads the first Enemy Critter in the queue', () => {
    const sim: SimulationState = structuredClone(fresh().getState().sim);
    const enemy = sim.critters['E-0'];
    if (!enemy) throw new Error('missing E-0');
    enemy.pc = 1;
    expect(nextSlotIndex(sim, 'ENEMY')).toBe(1);
    sim.turnQueue = ['P-0'];
    expect(nextSlotIndex(sim, 'ENEMY')).toBeNull();
  });
});
