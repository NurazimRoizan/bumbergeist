/**
 * Public API of the pure simulation engine.
 * Framework-agnostic: no React, Three.js, Zustand or timers in src/core.
 */
export {
  advanceCursor,
  areTorusAdjacent,
  BOARD_SIZE,
  DIRECTIONS,
  GRID_WIDTH,
  oppositeOf,
  scanStep,
  stepCell,
  toIndex,
  toRowCol,
  wrapAddress,
} from './address';
export { getPresetBelt, OPPONENT_PRESETS } from './presets';
export type { OpponentPreset } from './presets';
export {
  assertInvariants,
  createInitialState,
  DEFAULT_FACING,
  DEFAULT_MAX_ROUNDS,
  findInvariantViolations,
  isAlive,
  opponentOf,
  resetMatch,
  setBelt,
  spawnBody,
} from './state';
export { stepSimulation } from './step';
export {
  entriesOf,
  getSticker,
  isDirection,
  makeBelt,
  MAX_BELT_LENGTH,
  MIN_BELT_LENGTH,
  STICKER_CATALOG,
  STICKER_TYPES,
  validateBelt,
} from './stickers';
export type {
  BeltEntry,
  BoardCell,
  Critter,
  CritterStatus,
  Direction,
  EngineError,
  Result,
  SimulationState,
  SpeciesId,
  SpeciesState,
  StartFacing,
  StepResult,
  Sticker,
  StickerType,
  VisualEffect,
} from './types';
export { countTiles } from './victory';
