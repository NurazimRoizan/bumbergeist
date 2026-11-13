import { describe, expect, it } from 'vitest';
import { addCritter, getCritter, makeState, place } from '../core/test-utils';
import { areGridAdjacent, badgeFor, buildCellViews } from './viewModel';

describe('areGridAdjacent', () => {
  it.each([
    [8, 9, true], // same row, neighbors
    [9, 8, true],
    [8, 16, true], // vertical neighbors
    [0, 1, true],
    [62, 63, true],
    [7, 8, false], // row end -> next row start (1D neighbors, not grid neighbors)
    [15, 16, false],
    [63, 0, false], // ring seam
    [0, 63, false],
    [8, 8, false], // same cell
    [8, 10, false], // two apart
    [0, 9, false], // diagonal
  ])('areGridAdjacent(%i, %i) is %s', (a, b, expected) => {
    expect(areGridAdjacent(a, b)).toBe(expected);
  });
});

describe('buildCellViews', () => {
  it('returns 64 views in index order with row/col', () => {
    const views = buildCellViews(makeState());
    expect(views).toHaveLength(64);
    views.forEach((v, i) => {
      expect(v.index).toBe(i);
      expect(v.row).toBe(Math.floor(i / 8));
      expect(v.col).toBe(i % 8);
    });
  });

  it('maps the initial match: heads, bodies, empties', () => {
    const s = makeState(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'], ['PEEK_HOP', 'SHELL_HIDE']);
    const v = buildCellViews(s);
    expect(v[8]).toMatchObject({ kind: 'HEAD', species: 'PLAYER', critterId: 'P-0', segment: 0, jointNext: 9, jointPrev: null });
    expect(v[9]).toMatchObject({ kind: 'BODY', species: 'PLAYER', segment: 1, jointNext: 10, jointPrev: 8, badge: null });
    expect(v[10]).toMatchObject({ kind: 'BODY', segment: 2, jointNext: null, jointPrev: 9 });
    expect(v[41]).toMatchObject({ kind: 'HEAD', species: 'ENEMY', critterId: 'E-0', jointNext: 42 });
    expect(v[42]).toMatchObject({ kind: 'BODY', species: 'ENEMY', jointNext: null, jointPrev: 41 });
    const occupied = v.filter((c) => c.kind !== 'EMPTY').length;
    expect(occupied).toBe(5);
    expect(v[0]).toMatchObject({ kind: 'EMPTY', species: null, critterId: null, segment: null, badge: null });
  });

  it('badges only appear on head cells', () => {
    const v = buildCellViews(makeState());
    for (const c of v) if (c.kind !== 'HEAD') expect(c.badge).toBeNull();
    expect(v[8]?.badge).toBe('SLEEPING'); // fresh Critters sleep
  });

  // v2: a body wraps inside its row (torus), so 6, 7 continue at 0 of the SAME row. No joint is drawn across the wrap.
  it('breaks the joint where a body wraps a board edge', () => {
    const s = makeState(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'], ['PEEK_HOP', 'SHELL_HIDE']);
    place(s, 'P-0', 6); // 6, 7, 0
    const v = buildCellViews(s);
    expect(v[6]).toMatchObject({ jointNext: 7, jointPrev: null });
    expect(v[7]).toMatchObject({ jointNext: null, jointPrev: 6 }); // 7 -> 0 wraps the edge: not plain grid neighbours
    expect(v[0]).toMatchObject({ kind: 'BODY', segment: 2, jointNext: null, jointPrev: null });
    expect(v[0]?.species).toBe('PLAYER');
  });

  it('breaks the joint at the last row too (62, 63, then back to column 0 of the same row)', () => {
    const s = makeState(['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'], ['PEEK_HOP', 'SHELL_HIDE']);
    place(s, 'P-0', 62); // 62, 63, 56
    const v = buildCellViews(s);
    expect(v[62]).toMatchObject({ kind: 'HEAD', jointNext: 63 });
    expect(v[63]).toMatchObject({ jointNext: null, jointPrev: 62 });
    expect(v[56]).toMatchObject({ kind: 'BODY', segment: 2, jointPrev: null });
  });

  it('does not draw dead critters, even if a stale board cell remains', () => {
    const s = makeState();
    getCritter(s, 'E-0').status = 'DEAD';
    const v = buildCellViews(s);
    expect(v[41]).toMatchObject({ kind: 'EMPTY', species: null, critterId: null, badge: null });
    expect(v[8]?.kind).toBe('HEAD');
  });

  it('draws extra clones with their own ids', () => {
    const s = makeState(['PEEK_HOP', 'CLONE_EGG'], ['PEEK_HOP', 'SHELL_HIDE']);
    addCritter(s, 'P-1', 'PLAYER', 20);
    const v = buildCellViews(s);
    expect(v[20]).toMatchObject({ kind: 'HEAD', critterId: 'P-1', species: 'PLAYER' });
    expect(v[21]).toMatchObject({ kind: 'BODY', critterId: 'P-1' });
  });
});

describe('badgeFor', () => {
  const setup = () => {
    const s = makeState();
    return { s, p: getCritter(s, 'P-0'), e: getCritter(s, 'E-0') };
  };

  it('AWAKE has no badge', () => {
    const { s, p } = setup();
    p.status = 'AWAKE';
    expect(badgeFor(p, s)).toBeNull();
  });

  it('SLEEPING and SHIELDED map directly', () => {
    const { s, p } = setup();
    p.status = 'SLEEPING';
    expect(badgeFor(p, s)).toBe('SLEEPING');
    p.status = 'SHIELDED';
    expect(badgeFor(p, s)).toBe('SHIELDED');
  });

  it('LOCKED (enemy lock on this critter) outranks SHIELDED and SLEEPING', () => {
    const { s, p } = setup();
    s.species.ENEMY.lockedTargetCritterId = 'P-0';
    p.status = 'SLEEPING';
    expect(badgeFor(p, s)).toBe('LOCKED');
    p.status = 'SHIELDED';
    expect(badgeFor(p, s)).toBe('LOCKED');
    p.status = 'AWAKE';
    expect(badgeFor(p, s)).toBe('LOCKED');
  });

  it('shows LOCKED on the spotted critter only, using the opposing species lock', () => {
    const { s, p, e } = setup();
    s.species.PLAYER.lockedTargetCritterId = 'E-0'; // player has spotted the enemy
    expect(badgeFor(e, s)).toBe('LOCKED');
    expect(badgeFor(p, s)).toBe('SLEEPING'); // the spotter itself is not marked
  });

  it('is applied to the head cell in buildCellViews', () => {
    const { s } = setup();
    s.species.PLAYER.lockedTargetCritterId = 'E-0';
    const v = buildCellViews(s);
    expect(v[41]?.badge).toBe('LOCKED');
    expect(v[8]?.badge).toBe('SLEEPING');
  });
});
