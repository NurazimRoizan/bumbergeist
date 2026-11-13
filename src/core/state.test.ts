import { describe, expect, it } from 'vitest';
import { torusDistance } from './address';
import {
  assertInvariants,
  cloneState,
  createInitialState,
  findInvariantViolations,
  resetMatch,
  setBelt,
  spawnBody,
} from './state';
import { makeBelt } from './stickers';
import type { SimulationState, StickerType } from './types';

const beltOf = (n: number, type: StickerType = 'PEEK_HOP') => makeBelt(Array(n).fill(type));

const must = (r: ReturnType<typeof createInitialState>): SimulationState => {
  if (!r.ok) throw new Error(`unexpected error ${r.error.code}`);
  return r.value;
};

describe('createInitialState', () => {
  it('initializes the spec defaults', () => {
    const s = must(createInitialState(beltOf(3), beltOf(4)));
    expect(s.turnNumber).toBe(0);
    expect(s.maxRounds).toBe(60);
    expect(s.roundNumber).toBe(0);
    expect(s.turnsLeftInRound).toBe(2);
    expect(s.comboStepsThisTurn).toBe(0);
    expect(s.winner).toBeNull();
    expect(s.board).toHaveLength(64);
    expect(s.species.PLAYER.lockedTargetCritterId).toBeNull();
    expect(s.species.ENEMY.lockedTargetCritterId).toBeNull();
    expect(s.turnQueue).toEqual(['P-0', 'E-0']);
    expect(s.activeCritterId).toBe('P-0');

    const p = s.critters['P-0'];
    const e = s.critters['E-0'];
    expect(p?.bodyCells).toEqual([8, 9, 10]);
    expect(e?.bodyCells).toEqual([41, 42, 43, 44]);
    for (const c of [p, e]) {
      expect(c?.pc).toBe(0);
      expect(c?.status).toBe('SLEEPING');
      expect(c?.probeCursor).toBe(c?.bodyCells[0]);
    }
  });

  it('marks board occupancy and head flags', () => {
    const s = must(createInitialState(beltOf(2), beltOf(2)));
    expect(s.board[8]).toMatchObject({ occupantCritterId: 'P-0', occupantSpecies: 'PLAYER', isHead: true });
    expect(s.board[9]).toMatchObject({ occupantCritterId: 'P-0', isHead: false });
    expect(s.board[41]).toMatchObject({ occupantCritterId: 'E-0', occupantSpecies: 'ENEMY', isHead: true });
    expect(s.board[10]?.occupantCritterId).toBeNull();
  });

  it.each([2, 3, 4, 5, 6].flatMap((a) => [2, 3, 4, 5, 6].map((b) => [a, b] as const)))(
    'spawns without overlap and passes invariants for belts %i vs %i',
    (a, b) => {
      const s = must(createInitialState(beltOf(a), beltOf(b)));
      expect(findInvariantViolations(s)).toEqual([]);
      const occupied = s.board.filter((c) => c.occupantCritterId !== null).length;
      expect(occupied).toBe(a + b);
    },
  );

  it('is deterministic', () => {
    expect(createInitialState(beltOf(3), beltOf(5))).toEqual(createInitialState(beltOf(3), beltOf(5)));
  });

  it('rejects invalid belts with typed errors', () => {
    expect(createInitialState(beltOf(1), beltOf(3))).toEqual({
      ok: false,
      error: { code: 'BELT_TOO_SHORT', length: 1 },
    });
    expect(createInitialState(beltOf(3), beltOf(7))).toEqual({
      ok: false,
      error: { code: 'BELT_TOO_LONG', length: 7 },
    });
  });
});

describe('setBelt / resetMatch', () => {
  it('returns a fresh match with the Critter resized to the new belt', () => {
    const s = must(createInitialState(beltOf(3), beltOf(3)));
    const r = setBelt(s, 'PLAYER', beltOf(5));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.critters['P-0']?.bodyCells).toHaveLength(5);
    expect(r.value.species.ENEMY.belt).toHaveLength(3);
    expect(r.value.turnNumber).toBe(0);
    expect(findInvariantViolations(r.value)).toEqual([]);
  });

  it('discards mid-battle progress', () => {
    const s = must(createInitialState(beltOf(3), beltOf(3)));
    const dirty = cloneState(s);
    dirty.turnNumber = 40;
    dirty.species.PLAYER.lockedTargetCritterId = 'E-0';
    const r = setBelt(dirty, 'ENEMY', beltOf(4));
    expect(r.ok && r.value.turnNumber).toBe(0);
    expect(r.ok && r.value.species.PLAYER.lockedTargetCritterId).toBeNull();
  });

  it('rejects an invalid new belt without changing the input', () => {
    const s = must(createInitialState(beltOf(3), beltOf(3)));
    const r = setBelt(s, 'PLAYER', beltOf(1));
    expect(r.ok).toBe(false);
    expect(s.species.PLAYER.belt).toHaveLength(3);
  });

  it('resetMatch restores the initial state', () => {
    const s = must(createInitialState(beltOf(3), beltOf(4)));
    const dirty = cloneState(s);
    dirty.turnNumber = 99;
    dirty.winner = 'ENEMY';
    expect(resetMatch(dirty)).toEqual(s);
  });
});

describe('cloneState', () => {
  it('is structurally independent of the source', () => {
    const s = must(createInitialState(beltOf(3), beltOf(3)));
    const c = cloneState(s);
    c.board[8]!.occupantCritterId = null;
    c.critters['P-0']!.bodyCells.push(99);
    c.turnQueue.pop();
    c.species.PLAYER.lockedTargetCritterId = 'E-0';
    expect(s.board[8]?.occupantCritterId).toBe('P-0');
    expect(s.critters['P-0']?.bodyCells).toHaveLength(3);
    expect(s.turnQueue).toHaveLength(2);
    expect(s.species.PLAYER.lockedTargetCritterId).toBeNull();
  });
});

describe('assertInvariants', () => {
  const fresh = () => must(createInitialState(beltOf(3), beltOf(3)));

  it('passes on a fresh state', () => {
    expect(() => assertInvariants(fresh())).not.toThrow();
  });

  it('detects body/belt length desync', () => {
    const s = fresh();
    s.critters['P-0']!.bodyCells.pop();
    expect(findInvariantViolations(s).join()).toMatch(/belt\.length/);
  });

  it('detects orphan occupants', () => {
    const s = fresh();
    s.board[30]!.occupantCritterId = 'P-0';
    expect(findInvariantViolations(s).join()).toMatch(/orphan/);
  });

  it('detects overlapping critters', () => {
    const s = fresh();
    s.critters['E-0']!.bodyCells = [8, 9, 10];
    expect(findInvariantViolations(s).join()).toMatch(/multiple critters/);
  });

  it('detects disconnected bodies (v2: consecutive cells must be torus neighbors)', () => {
    const s = fresh();
    s.critters['P-0']!.bodyCells = [8, 9, 12];
    expect(findInvariantViolations(s).join()).toMatch(/not connected/);
  });

  it('detects dead critters in the queue and stale locks', () => {
    const s = fresh();
    s.critters['E-0']!.status = 'DEAD';
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    const msg = findInvariantViolations(s).join();
    expect(msg).toMatch(/non-living/);
    expect(msg).toMatch(/lock refers to dead/);
  });

  it('detects a lock on a friendly critter', () => {
    const s = fresh();
    s.species.PLAYER.lockedTargetCritterId = 'P-0';
    expect(findInvariantViolations(s).join()).toMatch(/friendly/);
  });

  // v2: a body may wrap across a board edge inside its row or column. The old ring seam (63 -> 0) is no longer a join.
  const placeBody = (cells: number[]): SimulationState => {
    const s = fresh();
    const p = s.critters['P-0']!;
    for (const cell of s.board) {
      if (cell.occupantCritterId === 'P-0') {
        cell.occupantCritterId = null;
        cell.occupantSpecies = null;
        cell.isHead = false;
      }
    }
    p.bodyCells = cells;
    cells.forEach((idx, i) => {
      const cell = s.board[idx]!;
      cell.occupantCritterId = 'P-0';
      cell.occupantSpecies = 'PLAYER';
      cell.isHead = i === 0;
    });
    return s;
  };

  it('accepts a body that wraps a board edge inside its row, and one that bends', () => {
    expect(findInvariantViolations(placeBody([62, 63, 56]))).toEqual([]);
    expect(findInvariantViolations(placeBody([20, 21, 29]))).toEqual([]); // turns a corner
  });

  it('rejects the v1 ring seam and row-end skew as joins', () => {
    expect(findInvariantViolations(placeBody([62, 63, 0])).join()).toMatch(/not connected/);
    expect(findInvariantViolations(placeBody([6, 7, 8])).join()).toMatch(/not connected/);
  });
});

describe('spawn layouts and start facing (v2)', () => {
  const FACINGS = ['LEFT', 'RIGHT', 'UP', 'DOWN'] as const;

  it('LEFT: Player head 8 (row 1), Enemy head 41 (row 5), bodies to the right', () => {
    expect(spawnBody('PLAYER', 'LEFT', 3)).toEqual([8, 9, 10]);
    expect(spawnBody('ENEMY', 'LEFT', 3)).toEqual([41, 42, 43]);
  });

  it('DOWN is a vertical line, head at the bottom, body above it', () => {
    expect(spawnBody('PLAYER', 'DOWN', 3)).toEqual([16, 8, 0]); // column 0, rows 2..0
    expect(spawnBody('ENEMY', 'DOWN', 3)).toEqual([39, 31, 23]); // column 7, rows 4..2
  });

  it('RIGHT mirrors LEFT (head at the right end) and UP mirrors DOWN (head at the top)', () => {
    expect(spawnBody('PLAYER', 'RIGHT', 3)).toEqual([10, 9, 8]);
    expect(spawnBody('ENEMY', 'RIGHT', 3)).toEqual([43, 42, 41]);
    expect(spawnBody('PLAYER', 'UP', 3)).toEqual([0, 8, 16]);
    expect(spawnBody('ENEMY', 'UP', 3)).toEqual([23, 31, 39]);
  });

  it('never overlaps and never wraps an edge at spawn, for every length and facing pair', () => {
    for (let pl = 2; pl <= 6; pl++) {
      for (let el = 2; el <= 6; el++) {
        for (const pf of FACINGS) {
          for (const ef of FACINGS) {
            const s = must(
              createInitialState(beltOf(pl), beltOf(el), undefined, { PLAYER: pf, ENEMY: ef }),
            );
            expect(findInvariantViolations(s)).toEqual([]);
            const cells = [...s.critters['P-0']!.bodyCells, ...s.critters['E-0']!.bodyCells];
            expect(new Set(cells).size).toBe(pl + el);
            // No wrap at spawn: neighbours are also plain (non-wrapping) grid neighbours.
            for (const c of [s.critters['P-0']!, s.critters['E-0']!]) {
              c.bodyCells.slice(1).forEach((cell, i) => {
                const prev = c.bodyCells[i]!;
                expect(Math.abs(Math.floor(cell / 8) - Math.floor(prev / 8)) + Math.abs((cell % 8) - (prev % 8))).toBe(1);
              });
            }
          }
        }
      }
    }
  });

  it('the head is the first cell, the cursor starts there, and the state remembers the facings', () => {
    const s = must(createInitialState(beltOf(4), beltOf(2), undefined, { PLAYER: 'DOWN', ENEMY: 'LEFT' }));
    const p = s.critters['P-0']!;
    expect(p.bodyCells).toEqual([24, 16, 8, 0]);
    expect(p.probeCursor).toBe(24);
    expect(s.board[24]).toMatchObject({ occupantCritterId: 'P-0', isHead: true });
    expect(s.startFacing).toEqual({ PLAYER: 'DOWN', ENEMY: 'LEFT' });
  });

  it('defaults to LEFT for both species', () => {
    const s = must(createInitialState(beltOf(3), beltOf(3)));
    expect(s.startFacing).toEqual({ PLAYER: 'LEFT', ENEMY: 'LEFT' });
  });

  it('resetMatch and setBelt keep the facings and lay the new body out accordingly', () => {
    const s = must(createInitialState(beltOf(3), beltOf(3), undefined, { PLAYER: 'DOWN', ENEMY: 'DOWN' }));
    const reset = resetMatch(s);
    expect(reset.startFacing).toEqual({ PLAYER: 'DOWN', ENEMY: 'DOWN' });
    expect(reset.critters['P-0']!.bodyCells).toEqual([16, 8, 0]);

    const longer = must(setBelt(s, 'PLAYER', beltOf(5)));
    expect(longer.startFacing).toEqual({ PLAYER: 'DOWN', ENEMY: 'DOWN' });
    expect(longer.critters['P-0']!.bodyCells).toEqual([32, 24, 16, 8, 0]);
    expect(longer.critters['E-0']!.bodyCells).toEqual([39, 31, 23]);
  });

  it('cloneState copies the facings instead of sharing them', () => {
    const s = must(createInitialState(beltOf(3), beltOf(3)));
    const copy = cloneState(s);
    expect(copy.startFacing).toEqual(s.startFacing);
    expect(copy.startFacing).not.toBe(s.startFacing);
  });
});

describe('custom start cells (sandbox)', () => {
  it('the head is the chosen cell and the body trails opposite to the facing, wrapping on the torus', () => {
    expect(spawnBody('PLAYER', 'LEFT', 3, 27)).toEqual([27, 28, 29]);
    expect(spawnBody('PLAYER', 'RIGHT', 3, 27)).toEqual([27, 26, 25]);
    expect(spawnBody('PLAYER', 'UP', 3, 27)).toEqual([27, 35, 43]);
    expect(spawnBody('PLAYER', 'DOWN', 3, 27)).toEqual([27, 19, 11]);
    expect(spawnBody('ENEMY', 'LEFT', 3, 7)).toEqual([7, 0, 1]); // wraps within the row
    expect(spawnBody('ENEMY', 'DOWN', 3, 8)).toEqual([8, 0, 56]); // wraps within the column
  });

  it('builds a valid state, remembers the head and keeps the cursor on it', () => {
    const s = must(
      createInitialState(beltOf(3), beltOf(2), undefined, { PLAYER: 'LEFT', ENEMY: 'LEFT' }, { PLAYER: 27, ENEMY: null }),
    );
    expect(findInvariantViolations(s)).toEqual([]);
    expect(s.startHead).toEqual({ PLAYER: 27, ENEMY: null });
    expect(s.critters['P-0']!.probeCursor).toBe(27);
    expect(s.critters['E-0']!.bodyCells).toEqual([41, 42]); // default layout
  });

  it('rejects overlapping bodies and out-of-range heads with typed errors', () => {
    const overlap = createInitialState(beltOf(3), beltOf(2), undefined, undefined, { PLAYER: 41, ENEMY: null });
    expect(overlap).toEqual({ ok: false, error: { code: 'SPAWN_OVERLAP' } });
    const bad = createInitialState(beltOf(3), beltOf(2), undefined, undefined, { PLAYER: 64, ENEMY: null });
    expect(bad).toEqual({ ok: false, error: { code: 'SPAWN_BAD_HEAD', species: 'PLAYER' } });
  });

  it('resetMatch keeps the heads; setBelt falls back to the default layout when a longer body would overlap', () => {
    const s = must(createInitialState(beltOf(2), beltOf(2), undefined, undefined, { PLAYER: 40, ENEMY: 42 }));
    expect(resetMatch(s).startHead).toEqual({ PLAYER: 40, ENEMY: 42 });
    const grown = must(setBelt(s, 'PLAYER', beltOf(3))); // 40, 41, 42 would hit the Enemy head
    expect(grown.startHead).toEqual({ PLAYER: null, ENEMY: null });
    expect(findInvariantViolations(grown)).toEqual([]);
  });
});

describe('fair opening (Bonk reach is 3)', () => {
  it('in the default LEFT layout neither side is within Bonk reach of the other, for every belt length', () => {
    for (let pl = 2; pl <= 6; pl++) {
      for (let el = 2; el <= 6; el++) {
        const s = must(createInitialState(beltOf(pl), beltOf(el)));
        const p = s.critters['P-0']!.bodyCells;
        const e = s.critters['E-0']!.bodyCells;
        const reach = (head: number, tiles: number[]): number => Math.min(...tiles.map((t) => torusDistance(head, t)));
        expect(reach(p[0]!, e)).toBeGreaterThan(3);
        expect(reach(e[0]!, p)).toBeGreaterThan(3);
      }
    }
  });
});

describe('Peek patience setting', () => {
  it('defaults to 8 per species and is kept by reset and setBelt', () => {
    const s = must(createInitialState(beltOf(3), beltOf(2)));
    expect([s.species.PLAYER.maxPeekMisses, s.species.ENEMY.maxPeekMisses]).toEqual([8, 8]);

    const custom = must(
      createInitialState(beltOf(3), beltOf(2), undefined, undefined, undefined, { PLAYER: 3, ENEMY: 12 }),
    );
    expect(resetMatch(custom).species.PLAYER.maxPeekMisses).toBe(3);
    const grown = must(setBelt(custom, 'ENEMY', beltOf(4)));
    expect([grown.species.PLAYER.maxPeekMisses, grown.species.ENEMY.maxPeekMisses]).toEqual([3, 12]);
  });

  it.each([0, 17, 2.5, Number.NaN])('rejects a patience of %s with a typed error', (bad) => {
    const result = createInitialState(beltOf(3), beltOf(2), undefined, undefined, undefined, { PLAYER: bad, ENEMY: 8 });
    expect(result).toEqual({ ok: false, error: { code: 'BAD_PATIENCE', species: 'PLAYER' } });
  });
});