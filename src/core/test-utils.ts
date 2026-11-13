import { stepCell } from './address';
import { occupy, createInitialState, vacate } from './state';
import { makeBelt } from './stickers';
import type {
  BeltEntry,
  Critter,
  SimulationState,
  SpeciesId,
  StartFacing,
  StickerType,
} from './types';

/** A horizontal body for tests: `length` cells from `head` going right, wrapping inside the row. */
const lineFrom = (head: number, length: number): number[] =>
  Array.from({ length }, (_, i) => stepCell(head, 'RIGHT', i));

/** Builds a fresh match from sticker types or entries (with directions). Test helper only. */
export const makeState = (
  player: (StickerType | BeltEntry)[] = ['PEEK_HOP', 'BONK_HAMMER', 'CLONE_EGG'],
  enemy: (StickerType | BeltEntry)[] = ['PEEK_HOP', 'SHELL_HIDE', 'CLONE_EGG'],
  facing?: Record<SpeciesId, StartFacing>,
): SimulationState => {
  const r = createInitialState(makeBelt(player), makeBelt(enemy), undefined, facing);
  if (!r.ok) throw new Error(`bad belts: ${r.error.code}`);
  return r.value;
};

export const getCritter = (state: SimulationState, id: string): Critter => {
  const c = state.critters[id];
  if (!c) throw new Error(`no critter ${id}`);
  return c;
};

/** Relocates a Critter so its head sits at `head`, keeping the board consistent. */
export const place = (state: SimulationState, id: string, head: number): Critter => {
  const c = getCritter(state, id);
  vacate(state.board, c.bodyCells);
  c.bodyCells = lineFrom(head, c.bodyCells.length);
  c.probeCursor = head;
  occupy(state.board, c);
  return c;
};

/** Adds an extra living Critter (e.g. a clone) at `head`, queued at the back. */
export const addCritter = (
  state: SimulationState,
  id: string,
  species: SpeciesId,
  head: number,
): Critter => {
  const length = state.species[species].belt.length;
  const c: Critter = {
    id,
    species,
    bodyCells: lineFrom(head, length),
    pc: 0,
    probeCursor: head,
    status: 'SLEEPING',
    missStreak: 0,
  };
  state.critters[id] = c;
  state.turnQueue.push(id);
  occupy(state.board, c);
  return c;
};
