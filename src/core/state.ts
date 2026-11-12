import { areTorusAdjacent, BOARD_SIZE, GRID_WIDTH, stepCell, toRowCol, wrapAddress } from './address';
import { validateBelt } from './stickers';
import type {
  BoardCell,
  Critter,
  Result,
  SimulationState,
  SpeciesId,
  SpeciesState,
  StartFacing,
  Sticker,
} from './types';

export const DEFAULT_MAX_ROUNDS = 60;
export const PLAYER_SPAWN_HEAD = 8; // Row 1, Col 0
export const ENEMY_SPAWN_HEAD = 49; // Row 6, Col 1
export const PLAYER_CRITTER_ID = 'P-0';
export const ENEMY_CRITTER_ID = 'E-0';

/** Both Critters start facing left, the same layout as core v1. */
export const DEFAULT_FACING: Readonly<Record<SpeciesId, StartFacing>> = { PLAYER: 'LEFT', ENEMY: 'LEFT' };

export const opponentOf = (species: SpeciesId): SpeciesId =>
  species === 'PLAYER' ? 'ENEMY' : 'PLAYER';

export const isAlive = (critter: Critter): boolean => critter.status !== 'DEAD';

/** Contiguous ascending body for a Critter whose head is at `head` (v1 ring layout). */
export const makeBodyCells = (head: number, length: number): number[] =>
  Array.from({ length }, (_, i) => wrapAddress(head + i));

/**
 * Where a Critter's body starts, head first.
 * - LEFT: the head is at a fixed cell and the body trails to the right (as in v1):
 *   Player head 8 (row 1, col 0), Enemy head 49 (row 6, col 1).
 * - DOWN: a vertical line with the head at the bottom and the body above it:
 *   Player in column 0 from row 0, Enemy in column 7 from row 2.
 * For lengths 2 to 6 none of the four Player/Enemy combinations overlap, and no
 * body crosses a board edge at the start (checked in state.test.ts).
 */
const LEFT_HEAD: Readonly<Record<SpeciesId, number>> = { PLAYER: 8, ENEMY: 49 };
const DOWN_TOP: Readonly<Record<SpeciesId, number>> = { PLAYER: 0, ENEMY: 23 };

export const spawnBody = (species: SpeciesId, facing: StartFacing, length: number): number[] => {
  if (facing === 'LEFT') {
    return Array.from({ length }, (_, i) => stepCell(LEFT_HEAD[species], 'RIGHT', i));
  }
  const head = stepCell(DOWN_TOP[species], 'DOWN', length - 1);
  return Array.from({ length }, (_, i) => stepCell(head, 'UP', i));
};

const makeEmptyBoard = (): BoardCell[] =>
  Array.from({ length: BOARD_SIZE }, (_, index) => {
    const { row, col } = toRowCol(index);
    return {
      index,
      row,
      col,
      occupantCritterId: null,
      occupantSpecies: null,
      isHead: false,
      lastProbedBy: null,
    };
  });

/** Writes a Critter's occupancy into the board (mutates `board`). */
export const occupy = (board: BoardCell[], critter: Critter): void => {
  critter.bodyCells.forEach((cellIndex, i) => {
    const cell = board[cellIndex];
    if (!cell) throw new Error(`occupy: invalid cell ${cellIndex}`);
    cell.occupantCritterId = critter.id;
    cell.occupantSpecies = critter.species;
    cell.isHead = i === 0;
  });
};

/** Clears occupancy for the given cells (mutates `board`). */
export const vacate = (board: BoardCell[], cells: readonly number[]): void => {
  for (const cellIndex of cells) {
    const cell = board[cellIndex];
    if (!cell) throw new Error(`vacate: invalid cell ${cellIndex}`);
    cell.occupantCritterId = null;
    cell.occupantSpecies = null;
    cell.isHead = false;
  }
};

/**
 * Structural copy of everything a step may mutate. Belts (Sticker arrays) are
 * shared by reference because the engine never mutates them.
 */
export const cloneState = (state: SimulationState): SimulationState => {
  const critters: Record<string, Critter> = {};
  for (const [id, c] of Object.entries(state.critters)) {
    critters[id] = { ...c, bodyCells: [...c.bodyCells] };
  }
  return {
    ...state,
    startFacing: { ...state.startFacing },
    board: state.board.map((cell) => ({ ...cell })),
    species: {
      PLAYER: { ...state.species.PLAYER },
      ENEMY: { ...state.species.ENEMY },
    },
    critters,
    turnQueue: [...state.turnQueue],
  };
};

const makeSpecies = (id: SpeciesId, name: string, belt: readonly Sticker[]): SpeciesState => ({
  id,
  name,
  belt,
  lockedTargetCritterId: null,
});

const makeCritter = (id: string, species: SpeciesId, facing: StartFacing, length: number): Critter => {
  const bodyCells = spawnBody(species, facing, length);
  return {
    id,
    species,
    bodyCells,
    pc: 0,
    probeCursor: bodyCells[0] ?? 0,
    status: 'SLEEPING',
  };
};

/** Creates a fresh match. Identical inputs always give deep-equal output. */
export const createInitialState = (
  playerBelt: readonly Sticker[],
  enemyBelt: readonly Sticker[],
  maxRounds: number = DEFAULT_MAX_ROUNDS,
  facing: Readonly<Record<SpeciesId, StartFacing>> = DEFAULT_FACING,
): Result<SimulationState> => {
  const p = validateBelt(playerBelt);
  if (!p.ok) return p;
  const e = validateBelt(enemyBelt);
  if (!e.ok) return e;

  const player = makeCritter(PLAYER_CRITTER_ID, 'PLAYER', facing.PLAYER, playerBelt.length);
  const enemy = makeCritter(ENEMY_CRITTER_ID, 'ENEMY', facing.ENEMY, enemyBelt.length);

  const board = makeEmptyBoard();
  occupy(board, player);
  occupy(board, enemy);

  return {
    ok: true,
    value: {
      turnNumber: 0,
      roundNumber: 0,
      maxRounds,
      startFacing: { PLAYER: facing.PLAYER, ENEMY: facing.ENEMY },
      turnsLeftInRound: 2,
      board,
      species: {
        PLAYER: makeSpecies('PLAYER', 'Blue Blobs', [...playerBelt]),
        ENEMY: makeSpecies('ENEMY', 'Orange Spikes', [...enemyBelt]),
      },
      critters: { [player.id]: player, [enemy.id]: enemy },
      turnQueue: [player.id, enemy.id],
      activeCritterId: player.id,
      comboStepsThisTurn: 0,
      nextCritterSeq: 1,
      winner: null,
    },
  };
};

/**
 * Replaces one species' belt and returns a freshly reset match, so Critter
 * body length can never desync from belt length.
 */
export const setBelt = (
  state: SimulationState,
  species: SpeciesId,
  belt: readonly Sticker[],
): Result<SimulationState> => {
  const playerBelt = species === 'PLAYER' ? belt : state.species.PLAYER.belt;
  const enemyBelt = species === 'ENEMY' ? belt : state.species.ENEMY.belt;
  return createInitialState(playerBelt, enemyBelt, state.maxRounds, state.startFacing);
};

/** Resets the match using the same belts and turn limit. */
export const resetMatch = (state: SimulationState): SimulationState => {
  const result = createInitialState(
    state.species.PLAYER.belt,
    state.species.ENEMY.belt,
    state.maxRounds,
    state.startFacing,
  );
  if (!result.ok) throw new Error('resetMatch: stored belts are invalid');
  return result.value;
};

/** Returns a list of human-readable invariant violations (empty when valid). */
export const findInvariantViolations = (state: SimulationState): string[] => {
  const v: string[] = [];

  if (state.board.length !== BOARD_SIZE) {
    v.push(`board length ${state.board.length} !== ${BOARD_SIZE}`);
    return v;
  }
  state.board.forEach((cell, i) => {
    if (cell.index !== i) v.push(`cell ${i} has index ${cell.index}`);
    if (cell.row !== Math.floor(i / GRID_WIDTH) || cell.col !== i % GRID_WIDTH) {
      v.push(`cell ${i} has wrong row/col`);
    }
  });

  // Expected occupancy derived from living Critters only.
  const expected = new Map<number, { id: string; species: SpeciesId; isHead: boolean }>();
  const living = Object.values(state.critters).filter(isAlive);

  for (const c of Object.values(state.critters)) {
    if (c.status === 'DEAD' && state.turnQueue.includes(c.id)) {
      v.push(`dead critter ${c.id} is in turnQueue`);
    }
  }

  for (const c of living) {
    const belt = state.species[c.species].belt;
    if (c.bodyCells.length !== belt.length) {
      v.push(`${c.id}: bodyCells.length ${c.bodyCells.length} !== belt.length ${belt.length}`);
    }
    c.bodyCells.forEach((cellIndex, i) => {
      const previous = c.bodyCells[i - 1];
      if (previous !== undefined && !areTorusAdjacent(previous, cellIndex)) {
        v.push(`${c.id}: body not connected at segment ${i}`);
      }
      if (expected.has(cellIndex)) {
        v.push(`${c.id}: cell ${cellIndex} claimed by multiple critters`);
      }
      expected.set(cellIndex, { id: c.id, species: c.species, isHead: i === 0 });
    });
    if (c.pc < 0 || c.pc >= belt.length) v.push(`${c.id}: pc ${c.pc} out of range`);
    if (c.probeCursor < 0 || c.probeCursor >= BOARD_SIZE) {
      v.push(`${c.id}: probeCursor ${c.probeCursor} out of range`);
    }
  }

  for (const cell of state.board) {
    const exp = expected.get(cell.index);
    if (exp) {
      if (cell.occupantCritterId !== exp.id) {
        v.push(`cell ${cell.index}: occupant ${cell.occupantCritterId} !== ${exp.id}`);
      }
      if (cell.occupantSpecies !== exp.species) v.push(`cell ${cell.index}: wrong species`);
      if (cell.isHead !== exp.isHead) v.push(`cell ${cell.index}: wrong isHead`);
    } else if (
      cell.occupantCritterId !== null ||
      cell.occupantSpecies !== null ||
      cell.isHead
    ) {
      v.push(`cell ${cell.index}: orphan occupant`);
    }
  }

  // Turn queue: exactly the living Critters, each once.
  const livingIds = new Set(living.map((c) => c.id));
  const queueSet = new Set(state.turnQueue);
  if (queueSet.size !== state.turnQueue.length) v.push('turnQueue has duplicates');
  for (const id of state.turnQueue) {
    if (!livingIds.has(id)) v.push(`turnQueue contains non-living critter ${id}`);
  }
  for (const id of livingIds) {
    if (!queueSet.has(id)) v.push(`living critter ${id} missing from turnQueue`);
  }
  if (state.activeCritterId !== (state.turnQueue[0] ?? null)) {
    v.push('activeCritterId is not the front of turnQueue');
  }

  // Locks must point at a living Critter of the opposing species.
  for (const sp of ['PLAYER', 'ENEMY'] as const) {
    const lock = state.species[sp].lockedTargetCritterId;
    if (lock === null) continue;
    const target = state.critters[lock];
    if (!target || !isAlive(target)) v.push(`${sp} lock refers to dead/missing critter ${lock}`);
    else if (target.species === sp) v.push(`${sp} lock refers to a friendly critter ${lock}`);
  }

  if (state.comboStepsThisTurn < 0 || state.comboStepsThisTurn > 6) {
    v.push(`comboStepsThisTurn ${state.comboStepsThisTurn} out of range`);
  }
  if (state.roundNumber < 0 || state.turnsLeftInRound < 0) {
    v.push('round counters must be non-negative');
  }

  return v;
};

export const assertInvariants = (state: SimulationState): void => {
  const violations = findInvariantViolations(state);
  if (violations.length > 0) {
    throw new Error(`Invariant violations:\n- ${violations.join('\n- ')}`);
  }
};
