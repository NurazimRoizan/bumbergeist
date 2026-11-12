/**
 * Pure TypeScript simulation types for Chomp & Clone.
 * Zero React or Three.js imports allowed here.
 */

export type SpeciesId = 'PLAYER' | 'ENEMY';

/** A compass direction on the 8x8 board. UP is toward row 0. */
export type Direction = 'UP' | 'RIGHT' | 'DOWN' | 'LEFT';

/** Which way a Critter's head points when a match starts. */
export type StartFacing = 'LEFT' | 'DOWN';

export type StickerType =
  | 'PEEK_HOP' // Probes +2 addresses ahead
  | 'PEEK_FAR' // Probes +5 addresses ahead
  | 'PEEK_SPIN' // Probes immediate orthogonal neighbors
  | 'BONK_HAMMER' // Kills currently Target-Locked enemy Critter
  | 'CLONE_EGG' // Claims empty contiguous cells and spawns a clone
  | 'SHELL_HIDE' // Clears any enemy Target Lock currently on this species
  | 'BOOT_SLIDE'; // Shifts Critter body one cell (toward lower addresses) if empty

export interface Sticker {
  readonly id: string;
  readonly type: StickerType;
  readonly emoji: string;
  readonly name: string;
  /** Kid-friendly tooltip text. */
  readonly tooltip: string;
  /** Used by PEEK_HOP (+2) and PEEK_FAR (+5). */
  readonly offsetStep?: number;
  /** True for stickers whose action has a direction (Peek Hop/Far, Rocket Hop, Clone Egg). */
  readonly directional: boolean;
  /**
   * Catalog entry: the default direction. Belt slot: the chosen direction.
   * Non-directional stickers always hold the canonical UP, which rules ignore.
   */
  readonly direction: Direction;
}

/** Plain-data form of a belt slot, used by presets, the store and the UI. */
export interface BeltEntry {
  readonly type: StickerType;
  readonly direction: Direction;
}

export type CritterStatus = 'AWAKE' | 'SLEEPING' | 'SHIELDED' | 'DEAD';

export interface Critter {
  id: string;
  species: SpeciesId;
  /** Ordered board cell indices (0..63). Index 0 is the Head. Length === belt.length. */
  bodyCells: number[];
  /** Instruction pointer into the species' Sticker Belt. */
  pc: number;
  /** Relative memory scan cursor (0..63), initialized to bodyCells[0]. */
  probeCursor: number;
  status: CritterStatus;
}

export interface SpeciesState {
  id: SpeciesId;
  name: string;
  /** Length strictly between 2 and 6. */
  belt: readonly Sticker[];
  /** Critter.id of the opposing organism this species has Peeked, or null. */
  lockedTargetCritterId: string | null;
}

export interface BoardCell {
  /** 0..63 (1D circular arena address). */
  index: number;
  row: number;
  col: number;
  occupantCritterId: string | null;
  occupantSpecies: SpeciesId | null;
  isHead: boolean;
  lastProbedBy: SpeciesId | null;
}

export interface SimulationState {
  /** Total Critter turns taken so far (informational; not used for the time limit). */
  turnNumber: number;
  /** Completed rounds. A round is one pass through the living turn queue. */
  roundNumber: number;
  /** Time limit in rounds. Default 60. */
  maxRounds: number;
  /** Start facing of each species; kept so a reset or belt change rebuilds the same layout. */
  startFacing: Record<SpeciesId, StartFacing>;
  /** Turns remaining before the current round completes. */
  turnsLeftInRound: number;
  /** Fixed length: 64. */
  board: BoardCell[];
  species: Record<SpeciesId, SpeciesState>;
  critters: Record<string, Critter>;
  /** Round-robin queue of living Critter IDs. */
  turnQueue: string[];
  activeCritterId: string | null;
  /** Guardrail counter against infinite Peek loops. */
  comboStepsThisTurn: number;
  /** Monotonic counter used to mint deterministic clone IDs. */
  nextCritterSeq: number;
  winner: SpeciesId | 'DRAW' | null;
}

export type VisualEffect =
  | { type: 'NONE' }
  | {
      type: 'PEEK_PING';
      critterId: string;
      species: SpeciesId;
      cell: number;
      hit: boolean;
      targetCritterId: string | null;
      /** The slot's direction; null for Dizzy Peek, which checks all four sides. */
      direction: Direction | null;
      /** True when an existing enemy Target Lock was revoked by this hit. */
      stoleLock: boolean;
      /** comboStepsThisTurn after this step. */
      comboStep: number;
    }
  | { type: 'HAMMER_SMASH'; critterId: string; targetCritterId: string; cells: number[] }
  | { type: 'BONK_FIZZLE'; critterId: string }
  | {
      type: 'EGG_HATCH';
      critterId: string;
      babyCritterId: string;
      cells: number[];
      direction: Direction;
    }
  | { type: 'CLONE_CRAMPED'; critterId: string }
  | { type: 'SHELL_UP'; critterId: string }
  | {
      type: 'SLIDE';
      critterId: string;
      moved: boolean;
      /** The body after the move, head first. */
      cells: number[];
      direction: Direction;
      /** The cell the tail left, or null when blocked. */
      vacated: number | null;
    }
  | { type: 'SLEEP_ZZZ'; critterId: string }
  | {
      type: 'MATCH_END';
      winner: SpeciesId | 'DRAW';
      reason: 'KNOCKOUT' | 'TIME_LIMIT';
    };

export interface StepResult {
  nextState: SimulationState;
  eventEffect: VisualEffect;
}

export type EngineError =
  | { code: 'BELT_TOO_SHORT'; length: number }
  | { code: 'BELT_TOO_LONG'; length: number }
  | { code: 'BELT_BAD_DIRECTION'; index: number };

export type Result<T> = { ok: true; value: T } | { ok: false; error: EngineError };
