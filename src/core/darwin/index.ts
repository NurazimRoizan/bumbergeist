/**
 * Public API of the Darwin 1961 engine (spec `darwin-1961`).
 * Framework-agnostic: no React, Three.js, Zustand or timers in src/core/darwin.
 */
export { assemble, disassemble, isEmptyWord } from './assemble';
export type { AssembleError, AssembleOptions, AssembleResult } from './assemble';
export { createGame, DEFAULT_EVENT_CAP, step } from './game';
export type { StepOptions, StepResult } from './game';
export { ISA, opInfoByCode, opInfoByName } from './isa';
export type { OpInfo, OperandRole } from './isa';
export { createRng } from './rng';
export { createSession, snapshotInterval } from './session';
export type { Session } from './session';
export { firstToRun, placeIndividuals, startCount, startShare, validateConfig } from './setup';
export type { Placement } from './setup';
export { restoreSnapshot, takeSnapshot } from './snapshot';
export type { Snapshot } from './snapshot';
export { isCorpse, isEmptyCell, wordAt } from './state';
export type { Arena, Game, Individual, ProbeRecord, SpeciesRuntime, SpeciesStats } from './state';
export { cellsBySpecies, createPopulationLog, eventText, populationStride, resultText, samplePopulation, summarize, summaryText } from './stats';
export type { PopulationLog, PopulationPoint, SpeciesSummary } from './stats';
export { violationText } from './umpire';
export {
  ARENA_SIZES,
  DEFAULT_ARENA_SIZE,
  DEFAULT_LOOP_LIMIT,
  DEFAULT_PROTECTED_LIMIT,
  DEFAULT_TIME_LIMIT,
  EMPTY_WORD,
  MODE,
  MODE_PREFIX,
  OP,
  OP_NAMES,
  PROTECTED_LIMITS,
  TIME_LIMITS,
  sizeCap,
} from './types';
export type {
  ControlReason,
  EndReason,
  GameConfig,
  GameEvent,
  GameEventKind,
  GameResult,
  Mode,
  OpName,
  Species,
  Violation,
  ViolationKind,
  Word,
} from './types';
export { assemblePreset, PRESETS, presetById, protectLine } from './presets';
export type { Preset, PresetId } from './presets';
export { consecutiveSeeds, createBatch, summarizeBatch } from './batch';
export type { Batch, BatchGameResult, BatchSummary } from './batch';
export * from './blocks';
export { blameBlock, blockOfViolation, originOf } from './blocks/blame';
export { presetBrain } from './blocks/presetBrains';
export { brainTextFor, heldShare, missionById, missionConfig, MISSIONS, missionStars, outcomeOf, sleeperBrain } from './missions';
export type { Mission, MissionOutcome, MissionRules, Stars } from './missions';
