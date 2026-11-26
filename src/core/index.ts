/**
 * Public API of the pure simulation engine.
 * Framework-agnostic: no React, Three.js, Zustand or timers in src/core.
 */
export {
  areTorusAdjacent,
  BOARD_SIZE,
  DIRECTIONS,
  GRID_WIDTH,
  nearestCell,
  oppositeOf,
  torusDistance,
  scanStep,
  stepCell,
  toIndex,
  toRowCol,
  wrapAddress,
} from './address';
export { getPresetBelt, OPPONENT_PRESETS } from './presets';
export { BONK_RANGE } from './rules/bonk';
export type { OpponentPreset } from './presets';
export {
  assertInvariants,
  createInitialState,
  DEFAULT_FACING,
  DEFAULT_HEADS,
  DEFAULT_MAX_ROUNDS,
  DEFAULT_PATIENCE,
  DEFAULT_PEEK_PATIENCE,
  MAX_PEEK_PATIENCE,
  MIN_PEEK_PATIENCE,
  findInvariantViolations,
  isAlive,
  opponentOf,
  patienceOf,
  resetMatch,
  setBelt,
  spawnBody,
} from './state';
export { stepSimulation } from './step';
export {
  entriesOf,
  getSticker,
  isDirection,
  isPeekType,
  makeBelt,
  MAX_BELT_LENGTH,
  MIN_BELT_LENGTH,
  PEEK_TYPES,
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
