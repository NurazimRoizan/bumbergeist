import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import {
  createInitialState,
  DEFAULT_FACING,
  entriesOf,
  makeBelt,
  OPPONENT_PRESETS,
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

export type PlaybackState = 'idle' | 'playing' | 'paused' | 'finished';
export type Speed = 1 | 2 | 4;
export type OpponentId = 'L1' | 'L2' | 'L3' | 'L4' | 'CUSTOM';
/** Belt actions accept plain sticker types (default direction) or entries with a chosen direction. */
export type BeltInput = StickerType | BeltEntry;

export const TICK_MS: Readonly<Record<Speed, number>> = { 1: 600, 2: 300, 4: 120 };
export const DEFAULT_PLAYER_BELT: readonly BeltEntry[] = entriesOfTypes([
  'PEEK_HOP',
  'BONK_HAMMER',
  'CLONE_EGG',
]);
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
  opponentId: OpponentId;
  customEnemyBelt: readonly BeltEntry[];
  /** Which way each species' head points when a match starts. Presets always use LEFT for the Enemy. */
  facing: Readonly<Record<SpeciesId, StartFacing>>;
  /** Null after a reset / opponent change / belt change. */
  published: PublishedEffect | null;
  /** +1 each time a fresh match replaces the current one (reset, opponent change, belt edit). */
  matchId: number;

  play(): void;
  pause(): void;
  togglePlay(): void;
  step(): void;
  cycleSpeed(): void;
  reset(): void;
  selectOpponent(id: OpponentId): void;
  /** Player belt editing. Each goes through the engine and resets the match; invalid belts are ignored. */
  addSticker(type: StickerType, direction?: Direction): void;
  removeStickerAt(index: number): void;
  setPlayerBelt(items: readonly BeltInput[]): void;
  /** Replaces a species' belt. ENEMY only applies while the opponent is CUSTOM. */
  setSpeciesBelt(species: SpeciesId, items: readonly BeltInput[]): void;
  /** Sets the sandbox Enemy belt; applies immediately when CUSTOM is selected. */
  setCustomEnemyBelt(items: readonly BeltInput[]): void;
  /** Sets a species' start facing and returns to a fresh idle match. ENEMY only applies while CUSTOM. */
  setFacing(species: SpeciesId, facing: StartFacing): void;
  /** Stops the playback clock (call on app unmount). */
  stopClock(): void;
}

const NEXT_SPEED: Readonly<Record<Speed, Speed>> = { 1: 2, 2: 4, 4: 1 };

const enemyEntriesFor = (id: OpponentId, custom: readonly BeltEntry[]): readonly BeltEntry[] => {
  if (id === 'CUSTOM') return custom;
  const level = Number(id.slice(1));
  const preset = OPPONENT_PRESETS.find((p) => p.level === level);
  if (!preset) throw new Error(`Unknown opponent ${id}`);
  return entriesOf(makeBelt(preset.belt));
};

/** Builds a fresh match; the inputs are always engine-valid belts. */
export const buildMatch = (
  playerEntries: readonly BeltEntry[],
  opponentId: OpponentId,
  customEnemyBelt: readonly BeltEntry[],
  facing: Readonly<Record<SpeciesId, StartFacing>> = DEFAULT_FACING,
): SimulationState => {
  const enemyEntries = enemyEntriesFor(opponentId, customEnemyBelt);
  const result = createInitialState(
    makeBelt(playerEntries),
    makeBelt(enemyEntries),
    undefined,
    facing,
  );
  if (!result.ok) throw new Error(`buildMatch: invalid belt (${result.error.code})`);
  return result.value;
};

/**
 * Store factory. The app uses the singleton below; tests create isolated
 * stores with their own clock.
 */
export const createGameStore = (clock: Clock = createClock()) =>
  create<GameStore>()(
    subscribeWithSelector((set, get) => {
      /** Replaces the match with a fresh one and returns to idle. */
      const applyFreshMatch = (sim: SimulationState, extra: Partial<GameStore> = {}): void => {
        clock.stop();
        set((s) => ({ sim, playback: 'idle', published: null, matchId: s.matchId + 1, ...extra }));
      };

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
      };

      const startClock = (): void => clock.start(TICK_MS[get().speed], doTick);

      const playerEntries = (): BeltEntry[] => entriesOf(get().sim.species.PLAYER.belt);

      return {
        sim: buildMatch(DEFAULT_PLAYER_BELT, 'L1', DEFAULT_CUSTOM_ENEMY_BELT, DEFAULT_FACING),
        playback: 'idle',
        speed: 1,
        opponentId: 'L1',
        customEnemyBelt: DEFAULT_CUSTOM_ENEMY_BELT,
        facing: DEFAULT_FACING,
        published: null,
        matchId: 0,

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
          set((s) => ({ speed: NEXT_SPEED[s.speed] }));
          if (get().playback === 'playing') startClock(); // restart at the new interval
        },

        reset() {
          applyFreshMatch(resetMatch(get().sim));
        },

        selectOpponent(id) {
          const { customEnemyBelt, facing } = get();
          // Presets always start with the Enemy facing left; only the sandbox lets it choose.
          const nextFacing = id === 'CUSTOM' ? facing : { ...facing, ENEMY: 'LEFT' as const };
          applyFreshMatch(buildMatch(playerEntries(), id, customEnemyBelt, nextFacing), {
            opponentId: id,
            facing: nextFacing,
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
          const { sim } = get();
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
          if (species === 'ENEMY' && opponentId !== 'CUSTOM') return;
          const nextFacing = { ...current, [species]: facing };
          const result = createInitialState(
            sim.species.PLAYER.belt,
            sim.species.ENEMY.belt,
            sim.maxRounds,
            nextFacing,
          );
          if (!result.ok) return;
          applyFreshMatch(result.value, { facing: nextFacing });
        },

        stopClock() {
          clock.stop();
        },
      };
    }),
  );

/** The app-wide store. */
export const useGameStore = createGameStore();
