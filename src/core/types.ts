/**
 * Pure TypeScript simulation types for Chomp & Clone.
 * Zero React or Three.js imports allowed here.
 */

export type SpeciesId = 'PLAYER' | 'ENEMY';

/** A compass direction on the 8x8 board. UP is toward row 0. */
export type Direction = 'UP' | 'RIGHT' | 'DOWN' | 'LEFT';

/** Which way a Critter's head points when a match starts. */
export type StartFacing = Direction;

export type StickerType =
  | 'PEEK_HOP' // Probes +2 addresses ahead
  | 'PEEK_FAR' // Probes +5 addresses ahead
  | 'PEEK_SPIN' // Probes immediate orthogonal neighbors
  | 'BONK_HAMMER' // Kills currently Target-Locked enemy Critter
  | 'CLONE_EGG' // Claims empty contiguous cells and spawns a clone
  | 'SHELL_HIDE' // Clears any enemy Target Lock currently on this species
  | 'BOOT_SLIDE' // Walks the Critter one tile in the slot's direction
  | 'BOOT_CHASE'; // Walks the Critter one tile toward the spotted enemy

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
  /** Belt slot of a Peek (Frog, Far, Dizzy) only: its own tries (1 to 16). Absent: the species' maxPeekMisses. */
  readonly patience?: number;
}

/** Plain-data form of a belt slot, used by presets, the store and the UI. */
export interface BeltEntry {
  readonly type: StickerType;
  readonly direction: Direction;
  /** Own tries of a peek slot, only present when set (see Sticker.patience). */
  readonly patience?: number;
}

export type CritterStatus = 'AWAKE' | 'SLEEPING' | 'SHIELDED' | 'DEAD';

export interface Critter {
  id: string;
  species: SpeciesId;
  /** Ordered board cell indices (0..63). Index 0 is the Head. Length === belt.length. */
  bodyCells: number[];
  /** Instruction pointer into the species' Sticker Belt. */
  pc: number;
  /** The last tile this Critter looked at with a peek (0..63); its head before the first peek. A peek never starts from it: it starts from the head. */
  probeCursor: number;
  status: CritterStatus;
  /** Consecutive Peek misses; a Peek stops repeating after too many (see rules/peek.ts). */
  missStreak: number;
}

export interface SpeciesState {
  id: SpeciesId;
  name: string;
  /** Length strictly between 2 and 6. */
  belt: readonly Sticker[];
  /** How many Peek misses in a row this species puts up with before its belt moves on (1..16). */
  maxPeekMisses: number;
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
  /** Custom start cell (the head) per species, or null for the umpire's default layout. Sandbox only. */
  startHead: Record<SpeciesId, number | null>;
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
      /** True only for a miss on an enemy tile whose Critter is SHIELDED; absent or false otherwise. */
      blockedByShield?: boolean;
      /** How many tiles from the head a Frog or Far Peek looked (it grows with each miss in a row); absent for Dizzy Peek. */
      distance?: number;
      /** comboStepsThisTurn after this step. */
      comboStep: number;
    }
  | { type: 'HAMMER_SMASH'; critterId: string; targetCritterId: string; cells: number[] }
  | {
      type: 'BONK_FIZZLE';
      critterId: string;
      /** NO_LOCK: nothing spotted. OUT_OF_RANGE: spotted, but farther than the Bonk reach (the lock stays). */
      reason: 'NO_LOCK' | 'OUT_OF_RANGE';
      /** The spotted enemy's tile nearest the hammer, for the too-far animation; null without a lock. */
      targetCell: number | null;
    }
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
  | { code: 'BELT_BAD_DIRECTION'; index: number }
  | { code: 'BELT_BAD_PATIENCE'; index: number }
  | { code: 'BAD_PATIENCE'; species: SpeciesId }
  | { code: 'SPAWN_OVERLAP' }
  | { code: 'SPAWN_BAD_HEAD'; species: SpeciesId };

export type Result<T> = { ok: true; value: T } | { ok: false; error: EngineError };
