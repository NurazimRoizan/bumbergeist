import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import {
  countTiles,
  createInitialState,
  DEFAULT_FACING,
  DEFAULT_HEADS,
  DEFAULT_PATIENCE,
  entriesOf,
  MAX_PEEK_PATIENCE,
  MIN_PEEK_PATIENCE,
  makeBelt,
  resetMatch,
  setBelt,
  stepSimulation,
} from '../core';
import type {
  BeltEntry,
  Direction,
  SimulationState,
  SpeciesId,
  StartFacing,
  StickerType,
  VisualEffect,
} from '../core';
import { defaultEntry, entriesOfTypes } from './beltModel';
import { createClock, type Clock } from './clock';
import { buildLessonState } from './lessonMatch';
import { createPatienceStorage } from './patiencePreference';
import type { PatienceStorage } from './patiencePreference';
import { settledEnd } from './settle';
import { beltFollowsRules } from '../daily/puzzle';
import type { DailyRules } from '../daily/puzzle';
import type { LessonMatch } from './lessonMatch';

export type PlaybackState = 'idle' | 'playing' | 'paused' | 'finished';
export type Speed = 1 | 2 | 4;
/** The sandbox is the store's own opponent; the old Levels L1 to L4 are gone (D115). */
export type OpponentId = 'CUSTOM';
/**
 * What the store can be playing: the sandbox (OpponentId), a tutorial lesson (selectLesson, D63) or a
 * campaign level (selectCampaignLevel, D79) or today's daily puzzle (selectDailyPuzzle, D98). Lessons, campaign levels and
 * daily puzzles bring their own match settings.
 */
export type ActiveOpponentId = OpponentId | 'LESSON' | 'CAMPAIGN' | 'DAILY';
/** Belt actions accept plain sticker types (default direction) or entries with a chosen direction. */
export type BeltInput = StickerType | BeltEntry;

// 1x is slow on purpose: a new player has time to see what each sticker did (owner feedback). 2x and 4x are unchanged.
export const TICK_MS: Readonly<Record<Speed, number>> = { 1: 900, 2: 300, 4: 120 };
export const DEFAULT_PLAYER_BELT: readonly BeltEntry[] = entriesOfTypes([
  'PEEK_HOP',
  'BONK_HAMMER',
  'CLONE_EGG',
]);
/**
 * Where the sandbox starts (peek-from-head spec, open item): the player at the umpire's default (cell 8, facing left)
 * and the enemy standing at cells 12 and 20 (head 20, facing down). The default belt then plays a short story: the
 * Frog Peek RIGHT misses once, its second try (4 tiles) spots the enemy, the Bonk is too far (4 tiles, reach is 3),
 * the Egg hatches, and a few turns later a Bonk lands. Found with the engine, about 10 turns; both belts are the
 * default ones. Lessons, levels and puzzles bring their own start cells and never read these.
 */
export const SANDBOX_FACING: Readonly<Record<SpeciesId, StartFacing>> = { PLAYER: 'LEFT', ENEMY: 'DOWN' };
export const SANDBOX_HEADS: Readonly<Record<SpeciesId, number | null>> = { PLAYER: null, ENEMY: 20 };
export const DEFAULT_CUSTOM_ENEMY_BELT: readonly BeltEntry[] = entriesOfTypes(['PEEK_HOP', 'BONK_HAMMER']);

/** The effect of the latest tick plus the state it produced. */
export interface PublishedEffect {
  /** Starts at 1 after a reset and increases by 1 per tick. */
  seq: number;
  effect: VisualEffect;
  state: SimulationState;
}

export interface GameStore {
  sim: SimulationState;
  playback: PlaybackState;
  speed: Speed;
  /** The fastest speed the player has earned (campaign wins, see `unlockedSpeeds`); `speed` never goes above it. */
  maxSpeed: Speed;
  opponentId: ActiveOpponentId;
  /** The name of the lesson being played while opponentId is LESSON, else null. */
  lessonName: string | null;
  /** The campaign level being played while opponentId is CAMPAIGN (its id and its match settings), else null. */
  campaign: { readonly levelId: string; readonly match: LessonMatch } | null;
  /** The daily puzzle being played while opponentId is DAILY (its id, match settings and rules), else null (D98). */
  daily: { readonly puzzleId: string; readonly match: LessonMatch; readonly rules: DailyRules } | null;
  /** The most stickers the player's belt may hold, or null for the engine's 6. Set by a daily puzzle's rules (D98, D101). */
  beltLimit: number | null;
  customEnemyBelt: readonly BeltEntry[];
  /** Which way each species' head points when a match starts. */
  facing: Readonly<Record<SpeciesId, StartFacing>>;
  /** Custom start cell (head) per species, or null for the umpire's layout. Sandbox only. */
  startHead: Readonly<Record<SpeciesId, number | null>>;
  /**
   * Peek patience per species (misses in a row before the belt moves on). The player's is their saved choice in every mode
   * but lessons; the enemy's is the level's or puzzle's own, and only the sandbox lets the player change it.
   */
  patience: Readonly<Record<SpeciesId, number>>;
  /** Which species the belt editor and the start-cell tap act on (the Enemy only in the sandbox). */
  editTarget: SpeciesId;
  /** Null after a reset / opponent change / belt change. */
  published: PublishedEffect | null;
  /** +1 each time a fresh match replaces the current one (reset, opponent change, belt edit). */
  matchId: number;
  /**
   * The round the match skipped to its end from, because no tile count could change any more (D112), or null. The
   * winner banner says so. Reset by every fresh match.
   */
  skippedFrom: number | null;

  play(): void;
  pause(): void;
  togglePlay(): void;
  step(): void;
  /** Skips the speeds above `maxSpeed`. */
  cycleSpeed(): void;
  /** Sets the fastest allowed speed; a higher current `speed` drops to it (and the running clock restarts once). */
  setMaxSpeed(speed: Speed): void;
  reset(): void;
  selectOpponent(id: OpponentId): void;
  /**
   * Starts a tutorial lesson (decision D63): its own opponent, start cells, patience and round limit, built with the
   * engine's createInitialState, with playerBelt as the player's belt. Belt edits and resets keep those settings.
   * The levels, the sandbox and the remembered level are not touched; selectOpponent leaves the lesson again.
   */
  selectLesson(match: LessonMatch, playerBelt: readonly BeltEntry[], name: string): void;
  /**
   * Starts a campaign level (decision D79) on the same path as a lesson: the level's opponent, start cells, facings,
   * patience and round limit, with playerBelt as the player's belt. The enemy belt is read-only and the sandbox
   * settings do not apply; belt edits and resets keep the level's settings. An invalid level changes nothing.
   */
  selectCampaignLevel(match: LessonMatch, playerBelt: readonly BeltEntry[], levelId: string): void;
  /**
   * Starts a daily puzzle (decisions D98, D101) on the same path as a campaign level, with the puzzle's rules: the belt
   * limit (`beltLimit`) and the allowed stickers are then enforced by the belt actions. A start belt that breaks the
   * rules, or an invalid match, changes nothing.
   */
  selectDailyPuzzle(match: LessonMatch, playerBelt: readonly BeltEntry[], puzzleId: string, rules: DailyRules): void;
  /**
   * Puts the sandbox back to how it began (D114): the default belts of both species, the umpire's start cells, the
   * default facings and patience, editing the player. Works from anywhere and leaves the opponent on the sandbox.
   */
  resetSandbox(): void;
  /** Player belt editing. Each goes through the engine and resets the match; invalid belts are ignored. */
  addSticker(type: StickerType, direction?: Direction): void;
  removeStickerAt(index: number): void;
  setPlayerBelt(items: readonly BeltInput[]): void;
  /** Replaces a species' belt. ENEMY only applies while the opponent is CUSTOM. */
  setSpeciesBelt(species: SpeciesId, items: readonly BeltInput[]): void;
  /** Sets the sandbox Enemy belt; applies immediately when CUSTOM is selected. */
  setCustomEnemyBelt(items: readonly BeltInput[]): void;
  /** Sets a species' start facing and returns to a fresh idle match. Only applies in the sandbox. */
  setFacing(species: SpeciesId, facing: StartFacing): void;
  /**
   * How many Peek misses in a row a species puts up with (1 to 16). Restarts the match. PLAYER works in the sandbox, a
   * campaign level and a daily puzzle, and is saved for the next match; ENEMY only in the sandbox; lessons ignore both.
   */
  setPatience(species: SpeciesId, misses: number): void;
  /** Chooses which species the belt editor and start-cell taps act on. */
  setEditTarget(species: SpeciesId): void;
  /**
   * Sandbox only, before the match starts: makes `cell` the start cell (head) of the edit target.
   * Returns false (and changes nothing) when the body would overlap the other Critter.
   */
  placeStart(cell: number): boolean;
  /** Stops the playback clock (call on app unmount). */
  stopClock(): void;
}


const NEXT_SPEED: Readonly<Record<Speed, Speed>> = { 1: 2, 2: 4, 4: 1 };

/** Builds a fresh match; the inputs are always engine-valid belts. */
export const buildMatch = (
  playerEntries: readonly BeltEntry[],
  opponentId: OpponentId,
  customEnemyBelt: readonly BeltEntry[],
  facing: Readonly<Record<SpeciesId, StartFacing>> = DEFAULT_FACING,
  heads: Readonly<Record<SpeciesId, number | null>> = DEFAULT_HEADS,
  patience: Readonly<Record<SpeciesId, number>> = DEFAULT_PATIENCE,
): SimulationState => {
  void opponentId; // only the sandbox is built here (D115)
  const result = createInitialState(
    makeBelt(playerEntries),
    makeBelt(customEnemyBelt),
    undefined,
    facing,
    heads,
    patience,
  );
  if (!result.ok) throw new Error(`buildMatch: invalid belt (${result.error.code})`);
  return result.value;
};

/**
 * Store factory. The app uses the singleton below; tests create isolated
 * stores with their own clock.
 */
export const createGameStore = (clock: Clock = createClock(), patienceStorage: PatienceStorage = createPatienceStorage()) =>
  create<GameStore>()(
    subscribeWithSelector((set, get) => {
      /** Replaces the match with a fresh one and returns to idle. */
      const applyFreshMatch = (sim: SimulationState, extra: Partial<GameStore> = {}): void => {
        clock.stop();
        set((s) => ({
          sim,
          playback: 'idle',
          published: null,
          matchId: s.matchId + 1,
          skippedFrom: null,
          startHead: sim.startHead,
          patience: { PLAYER: sim.species.PLAYER.maxPeekMisses, ENEMY: sim.species.ENEMY.maxPeekMisses },
          ...extra,
        }));
      };

      /** D112: when the tile counts last changed, so the look-ahead only runs after a full quiet round. */
      let quiet = { matchId: -1, player: -1, enemy: -1, changedRound: 0 };

      /** One engine step. Publishes the effect and finishes the match on a winner. */
      const doTick = (): void => {
        const { sim, published } = get();
        if (sim.winner !== null) return;
        const { nextState, eventEffect } = stepSimulation(sim);
        const finished = nextState.winner !== null;
        if (finished) clock.stop();
        set((s) => ({
          sim: nextState,
          published: { seq: (published?.seq ?? 0) + 1, effect: eventEffect, state: nextState },
          playback: finished ? 'finished' : s.playback,
        }));
        // D112: at each new round of a playing match, look ahead; when nothing can change any more, jump to the end.
        // Not in a tutorial lesson (its coach steps follow the match), and never on Step (playback is not 'playing').
        const player = countTiles(nextState, 'PLAYER');
        const enemy = countTiles(nextState, 'ENEMY');
        const { matchId } = get();
        if (quiet.matchId !== matchId || quiet.player !== player || quiet.enemy !== enemy) {
          quiet = { matchId, player, enemy, changedRound: nextState.roundNumber };
        }
        if (
          !finished &&
          nextState.roundNumber !== sim.roundNumber &&
          nextState.roundNumber > quiet.changedRound &&
          get().playback === 'playing' &&
          get().opponentId !== 'LESSON'
        ) {
          const end = settledEnd(nextState);
          if (end !== null) {
            clock.stop();
            set((s) => ({
              sim: end.state,
              published: { seq: (s.published?.seq ?? 0) + 1, effect: end.effect, state: end.state },
              playback: 'finished',
              skippedFrom: nextState.roundNumber,
            }));
          }
        }
      };

      const startClock = (): void => clock.start(TICK_MS[get().speed], doTick);

      /** A lesson or a campaign level: a match with its own settings (D63, D79). Invalid settings change nothing. */
      const applyOwnMatch = (
        match: LessonMatch,
        playerBelt: readonly BeltEntry[],
        kind: Pick<GameStore, 'opponentId' | 'lessonName' | 'campaign' | 'daily' | 'beltLimit'>,
      ): void => {
        // Lessons keep their fixed patience (their scripts need exact events); levels and puzzles use the player's.
        const own = kind.opponentId === 'LESSON' ? match : { ...match, playerPatience: patienceStorage.load() };
        const built = buildLessonState(own, playerBelt);
        if (!built.ok) return;
        applyFreshMatch(built.value, {
          ...kind,
          facing: { PLAYER: match.playerFacing, ENEMY: match.enemyFacing },
          editTarget: 'PLAYER',
        });
      };

      const playerEntries = (): BeltEntry[] => entriesOf(get().sim.species.PLAYER.belt);

      /** The player's saved patience over a species' patience (the enemy keeps its own). Read each time, so a Reset saved data is seen. */
      const withSavedPatience = (patience: Readonly<Record<SpeciesId, number>>): Readonly<Record<SpeciesId, number>> => ({
        ...patience,
        PLAYER: patienceStorage.load(),
      });

      return {
        // A neutral first board: the sandbox with its defaults. The app puts the next campaign level on it at startup
        // (main.tsx, D115), so no player ever sees it by itself.
        sim: buildMatch(DEFAULT_PLAYER_BELT, 'CUSTOM', DEFAULT_CUSTOM_ENEMY_BELT, SANDBOX_FACING, SANDBOX_HEADS, withSavedPatience(DEFAULT_PATIENCE)),
        playback: 'idle',
        speed: 1,
        maxSpeed: 1,
        opponentId: 'CUSTOM',
        lessonName: null,
        campaign: null,
        daily: null,
        beltLimit: null,
        customEnemyBelt: DEFAULT_CUSTOM_ENEMY_BELT,
        facing: SANDBOX_FACING,
        startHead: SANDBOX_HEADS,
        patience: withSavedPatience(DEFAULT_PATIENCE),
        editTarget: 'PLAYER',
        published: null,
        matchId: 0,
        skippedFrom: null,

        play() {
          const { playback } = get();
          if (playback !== 'idle' && playback !== 'paused') return;
          set({ playback: 'playing' });
          startClock();
        },

        pause() {
          if (get().playback !== 'playing') return;
          clock.stop();
          set({ playback: 'paused' });
        },

        togglePlay() {
          if (get().playback === 'playing') get().pause();
          else get().play();
        },

        step() {
          const { playback } = get();
          if (playback !== 'idle' && playback !== 'paused') return;
          set({ playback: 'paused' });
          doTick(); // switches to 'finished' if this tick decides the match
        },

        cycleSpeed() {
          // Walk the ring until an allowed speed (1 is always allowed, so this ends).
          const { speed, maxSpeed } = get();
          let next = NEXT_SPEED[speed];
          while (next > maxSpeed) next = NEXT_SPEED[next];
          if (next === speed) return;
          set({ speed: next });
          if (get().playback === 'playing') startClock(); // restart at the new interval
        },

        setMaxSpeed(maxSpeed) {
          const { speed, maxSpeed: current } = get();
          if (maxSpeed === current) return;
          const lowered = speed > maxSpeed;
          set(lowered ? { maxSpeed, speed: maxSpeed } : { maxSpeed });
          if (lowered && get().playback === 'playing') startClock();
        },

        reset() {
          applyFreshMatch(resetMatch(get().sim));
        },

        selectOpponent(id) {
          const { customEnemyBelt, facing, startHead, patience, editTarget, opponentId } = get();
          // The facings, start cells and patience a lesson, a campaign level or a daily puzzle left in the store are theirs,
          // not the sandbox's, so the sandbox then starts from its defaults; picking the sandbox again keeps its own.
          const keepSandbox = id === 'CUSTOM' && opponentId === 'CUSTOM';
          const nextFacing = keepSandbox ? facing : SANDBOX_FACING;
          const nextHeads = keepSandbox ? startHead : SANDBOX_HEADS;
          const nextPatience = keepSandbox ? patience : withSavedPatience(DEFAULT_PATIENCE);
          applyFreshMatch(buildMatch(playerEntries(), id, customEnemyBelt, nextFacing, nextHeads, nextPatience), {
            opponentId: id,
            lessonName: null,
            campaign: null,
            daily: null,
            beltLimit: null,
            facing: nextFacing,
            editTarget: id === 'CUSTOM' ? editTarget : 'PLAYER',
          });
        },

        resetSandbox() {
          applyFreshMatch(buildMatch(DEFAULT_PLAYER_BELT, 'CUSTOM', DEFAULT_CUSTOM_ENEMY_BELT, SANDBOX_FACING, SANDBOX_HEADS, withSavedPatience(DEFAULT_PATIENCE)), {
            opponentId: 'CUSTOM',
            lessonName: null,
            campaign: null,
            daily: null,
            beltLimit: null,
            customEnemyBelt: DEFAULT_CUSTOM_ENEMY_BELT,
            facing: SANDBOX_FACING,
            editTarget: 'PLAYER',
          });
        },

        selectLesson(match, playerBelt, name) {
          applyOwnMatch(match, playerBelt, { opponentId: 'LESSON', lessonName: name, campaign: null, daily: null, beltLimit: null });
        },

        selectCampaignLevel(match, playerBelt, levelId) {
          applyOwnMatch(match, playerBelt, {
            opponentId: 'CAMPAIGN',
            lessonName: null,
            campaign: { levelId, match },
            daily: null,
            beltLimit: null,
          });
        },

        selectDailyPuzzle(match, playerBelt, puzzleId, rules) {
          if (!beltFollowsRules(playerBelt, rules)) return;
          applyOwnMatch(match, playerBelt, {
            opponentId: 'DAILY',
            lessonName: null,
            campaign: null,
            daily: { puzzleId, match, rules },
            beltLimit: rules.maxLength ?? null,
          });
        },

        addSticker(type, direction) {
          const entry = direction === undefined ? defaultEntry(type) : { type, direction };
          get().setPlayerBelt([...playerEntries(), entry]);
        },

        removeStickerAt(index) {
          const current = playerEntries();
          if (!Number.isInteger(index) || index < 0 || index >= current.length) return;
          get().setPlayerBelt(current.filter((_, i) => i !== index));
        },

        setPlayerBelt(items) {
          const { sim, daily } = get();
          // A daily puzzle's rules (D98, D101): a belt that is too long or has a sticker that is not allowed changes nothing.
          if (daily !== null && !beltFollowsRules(items, daily.rules)) return;
          // Validation and the reset both come from the engine; invalid belts change nothing.
          const result = setBelt(sim, 'PLAYER', makeBelt(items));
          if (!result.ok) return;
          applyFreshMatch(result.value);
        },

        setSpeciesBelt(species, items) {
          if (species === 'PLAYER') get().setPlayerBelt(items);
          else if (get().opponentId === 'CUSTOM') get().setCustomEnemyBelt(items);
        },

        setCustomEnemyBelt(items) {
          const { sim, opponentId } = get();
          const belt = makeBelt(items);
          const result = setBelt(sim, 'ENEMY', belt);
          if (!result.ok) return; // invalid: leave everything untouched
          const entries = entriesOf(belt);
          if (opponentId === 'CUSTOM') applyFreshMatch(result.value, { customEnemyBelt: entries });
          else set({ customEnemyBelt: entries });
        },

        setFacing(species, facing) {
          const { sim, opponentId, facing: current } = get();
          if (opponentId !== 'CUSTOM') return; // the umpire sets the start outside the sandbox
          const nextFacing = { ...current, [species]: facing };
          const result = createInitialState(
            sim.species.PLAYER.belt,
            sim.species.ENEMY.belt,
            sim.maxRounds,
            nextFacing,
            sim.startHead,
            get().patience,
          );
          if (!result.ok) return;
          applyFreshMatch(result.value, { facing: nextFacing });
        },

        setPatience(species, misses) {
          const { sim, opponentId, facing, patience } = get();
          // Lessons keep their fixed patience; the enemy's is the level's or puzzle's own (sandbox only).
          if (opponentId === 'LESSON' || (species === 'ENEMY' && opponentId !== 'CUSTOM')) return;
          if (!Number.isInteger(misses) || misses < MIN_PEEK_PATIENCE || misses > MAX_PEEK_PATIENCE) return;
          const result = createInitialState(
            sim.species.PLAYER.belt,
            sim.species.ENEMY.belt,
            sim.maxRounds,
            facing,
            sim.startHead,
            { ...patience, [species]: misses },
          );
          if (!result.ok) return;
          if (species === 'PLAYER') patienceStorage.save(misses);
          applyFreshMatch(result.value);
        },

        setEditTarget(species) {
          if (species === 'ENEMY' && get().opponentId !== 'CUSTOM') return;
          set({ editTarget: species });
        },

        placeStart(cell) {
          const { sim, opponentId, facing, editTarget, startHead, patience } = get();
          if (opponentId !== 'CUSTOM' || sim.turnNumber !== 0) return false;
          const nextHeads = { ...startHead, [editTarget]: cell };
          const result = createInitialState(
            sim.species.PLAYER.belt,
            sim.species.ENEMY.belt,
            sim.maxRounds,
            facing,
            nextHeads,
            patience,
          );
          if (!result.ok) return false;
          applyFreshMatch(result.value);
          return true;
        },

        stopClock() {
          clock.stop();
        },
      };
    }),
  );

/** The app-wide store. */
export const useGameStore = createGameStore();
