import { isAlive, opponentOf, toRowCol } from '../core';
import type { Critter, SimulationState, SpeciesId } from '../core';

/** Status badge shown on a Critter's head. Priority: LOCKED > SHIELDED > SLEEPING. */
export type Badge = 'LOCKED' | 'SHIELDED' | 'SLEEPING';

export interface CellView {
  index: number;
  row: number;
  col: number;
  kind: 'EMPTY' | 'HEAD' | 'BODY';
  species: SpeciesId | null;
  critterId: string | null;
  /** Position within the Critter's body (0 = head); null for empty cells. */
  segment: number | null;
  /** Board index of the next body segment, only when it is grid-adjacent; else null. */
  jointNext: number | null;
  /** Board index of the previous body segment, only when it is grid-adjacent; else null. */
  jointPrev: number | null;
  /** Only ever set on head cells. */
  badge: Badge | null;
}

/** True when two board indices are orthogonal neighbors on the 8x8 grid (no wrap-around). */
export const areGridAdjacent = (a: number, b: number): boolean => {
  const pa = toRowCol(a);
  const pb = toRowCol(b);
  return Math.abs(pa.row - pb.row) + Math.abs(pa.col - pb.col) === 1;
};

/** The badge for a Critter's head, or null when none applies (e.g. AWAKE). */
export const badgeFor = (critter: Critter, sim: SimulationState): Badge | null => {
  if (sim.species[opponentOf(critter.species)].lockedTargetCritterId === critter.id) return 'LOCKED';
  if (critter.status === 'SHIELDED') return 'SHIELDED';
  if (critter.status === 'SLEEPING') return 'SLEEPING';
  return null;
};

const emptyView = (index: number): CellView => {
  const { row, col } = toRowCol(index);
  return {
    index,
    row,
    col,
    kind: 'EMPTY',
    species: null,
    critterId: null,
    segment: null,
    jointNext: null,
    jointPrev: null,
    badge: null,
  };
};

const jointTarget = (from: number, to: number | undefined): number | null =>
  to !== undefined && areGridAdjacent(from, to) ? to : null;

/**
 * One view per board cell (64 entries, in index order). Dead Critters are never
 * drawn. Bodies that wrap a row end or the ring seam get no joint across the
 * wrap, so those segments render separately in the same color.
 */
export const buildCellViews = (sim: SimulationState): CellView[] =>
  sim.board.map((cell) => {
    const view = emptyView(cell.index);
    if (cell.occupantCritterId === null) return view;

    const critter = sim.critters[cell.occupantCritterId];
    if (!critter || !isAlive(critter)) return view;

    const segment = critter.bodyCells.indexOf(cell.index);
    if (segment === -1) return view;

    const isHead = segment === 0;
    return {
      ...view,
      kind: isHead ? 'HEAD' : 'BODY',
      species: critter.species,
      critterId: critter.id,
      segment,
      jointNext: jointTarget(cell.index, critter.bodyCells[segment + 1]),
      jointPrev: jointTarget(cell.index, critter.bodyCells[segment - 1]),
      badge: isHead ? badgeFor(critter, sim) : null,
    };
  });
