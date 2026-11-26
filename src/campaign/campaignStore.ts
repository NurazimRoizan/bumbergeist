import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { countTiles, entriesOf } from '../core';
import type { BeltEntry, SimulationState, StickerType } from '../core';
import type { LessonMatch } from '../store/lessonMatch';
import type { ActiveOpponentId, PlaybackState, Speed } from '../store/useGameStore';
import { LEVELS, levelById } from './levels';
import { EMPTY_PROGRESS, currentLevelId, newlyUnlocked, newlyUnlockedSpeed, recordOf, recordResult, unlockedLevels, unlockedSpeeds, usableStickers, withLastBelt } from './progress';
import type { Progress } from './progress';
import type { ProgressStorage } from './progressStorage';
import { starsFor } from './stars';
import type { MatchOutcome, Stars } from './stars';
import type { CampaignLevel } from './types';

/**
 * The campaign's own store (campaign task 3.2): progress, the level being played and the result of the last finished
 * campaign match. It watches the game store and records a result once per finished match, then saves. It starts
 * levels through the game store's `selectCampaignLevel` (D79). No React, no audio, no screens: callers play sounds
 * after the edit and change screens themselves.
 */

/** The slice of the game store this store uses. */
export interface CampaignGameLike {
  getState(): {
    readonly opponentId: ActiveOpponentId;
    readonly campaign: { readonly levelId: string } | null;
    readonly playback: PlaybackState;
    readonly matchId: number;
    readonly sim: SimulationState;
    selectCampaignLevel(match: LessonMatch, playerBelt: readonly BeltEntry[], levelId: string): void;
    reset(): void;
  };
  subscribe(listener: (state: CampaignGameState, previous: CampaignGameState) => void): () => void;
}
type CampaignGameState = ReturnType<CampaignGameLike['getState']>;

/** What happened in the last finished campaign match (the winner banner reads it, task 5.2). */
export interface LevelResult {
  readonly levelId: string;
  readonly matchId: number;
  readonly outcome: MatchOutcome;
  /** Stars for this match (not the best). */
  readonly stars: Stars;
  /** The best stars before this match. */
  readonly previousStars: Stars;
  /** The best rounds before this match (null before the first win). */
  readonly previousBestRounds: number | null;
  /** Stickers this match unlocked for the first time ("New sticker!"). */
  readonly newStickers: readonly StickerType[];
  /** The faster speed this match allowed for the first time ("Faster play!"), or null. */
  readonly unlockedSpeed: Speed | null;
  /** The next level, when this match opened or had opened it; null after the last level or a loss on a new level. */
  readonly nextLevelId: string | null;
  /** Losses in a row on this level, this one included (0 after a win). For the hint (requirement 7.5). */
  readonly lossStreak: number;
}

export interface CampaignState {
  readonly progress: Progress;
  /** The level started from the campaign, or null. */
  readonly activeLevelId: string | null;
  readonly lastResult: LevelResult | null;
  /** Losses in a row per level, in memory only. */
  readonly lossStreaks: Readonly<Record<string, number>>;

  /** Starts an unlocked level with the last belt used there (or its start belt). False when locked or unknown. */
  startLevel(levelId: string): boolean;
  /** Plays the active level again with the same belt (Try again). False when no campaign level is on the board. */
  retry(): boolean;
  /** Starts the level after the active one when it is unlocked. False otherwise. */
  next(): boolean;
  /**
   * Starts the next level to beat (level 1 for a new player), what Play continues with (D96). The app's board when
   * nothing else was chosen: at startup, after Reset saved data, after a lesson that had nothing to put back (D115).
   */
  startNext(): boolean;
  /** Back to no progress and no level (Reset saved data); does not save. */
  reset(): void;
  /** Watches the game store; returns the function that stops it. Call once at startup. */
  attach(): () => void;
}

export interface CampaignDeps {
  readonly game: CampaignGameLike;
  readonly storage: ProgressStorage;
  readonly levels?: readonly CampaignLevel[];
}

/** How a finished state ended, read off the board (the engine reports no end step for a knockout). */
export function outcomeOf(sim: SimulationState): MatchOutcome {
  const playerTiles = countTiles(sim, 'PLAYER');
  const enemyTiles = countTiles(sim, 'ENEMY');
  const reason = sim.winner === null ? null : playerTiles === 0 || enemyTiles === 0 ? 'KNOCKOUT' : 'TIME_LIMIT';
  return { winner: sim.winner, reason, rounds: sim.roundNumber, belt: entriesOf(sim.species.PLAYER.belt) };
}

/** The belt to start a level with: the last one used there when it is still made of usable stickers, else the start belt. */
export function beltForLevel(progress: Progress, level: CampaignLevel, levels: readonly CampaignLevel[] = LEVELS): readonly BeltEntry[] {
  const last = recordOf(progress, level.id).lastBelt;
  const usable = new Set(usableStickers(progress, level, levels));
  return last !== null && last.every((e) => usable.has(e.type)) ? last : level.startBelt;
}

/**
 * Keeps the game store's fastest allowed speed equal to what the saved progress has earned: now, and on every change of
 * progress (a win, Reset saved data). It lives here, not in ttach, so the speed is right even when the campaign
 * screen is never opened. Returns the function that stops it.
 */
export function keepMaxSpeedInSync(
  campaign: { getState(): { readonly progress: Progress }; subscribe(listener: (state: { readonly progress: Progress }) => void): () => void },
  game: { getState(): { setMaxSpeed(speed: Speed): void } },
  levels: readonly CampaignLevel[] = LEVELS,
): () => void {
  const sync = (): void => game.getState().setMaxSpeed(unlockedSpeeds(campaign.getState().progress, levels));
  sync();
  return campaign.subscribe(sync); // plain subscribe: a repeated value changes nothing in the game store
}

export const createCampaignStore = ({ game, storage, levels = LEVELS }: CampaignDeps) => {
  const find = (id: string): CampaignLevel | undefined => (levels === LEVELS ? levelById(id) : levels.find((l) => l.id === id));
  const after = (level: CampaignLevel): CampaignLevel | undefined => levels.find((l) => l.number === level.number + 1);
  /** The last match id recorded, so a finished match is counted once. */
  let recordedMatch = -1;

  return create<CampaignState>()(
    subscribeWithSelector((set, get) => {
      const start = (level: CampaignLevel): void => {
        game.getState().selectCampaignLevel(level.match, beltForLevel(get().progress, level, levels), level.id);
        set({ activeLevelId: level.id, lastResult: null });
      };

      const onFinished = (g: CampaignGameState): void => {
        const levelId = g.campaign?.levelId;
        if (g.opponentId !== 'CAMPAIGN' || levelId === undefined || g.matchId === recordedMatch) return;
        const level = find(levelId);
        if (!level) return;
        recordedMatch = g.matchId;
        const outcome = outcomeOf(g.sim);
        const before = get().progress;
        const progress = recordResult(before, level, outcome);
        storage.save(progress);
        const won = outcome.winner === 'PLAYER';
        const streak = won ? 0 : (get().lossStreaks[level.id] ?? 0) + 1;
        const next = after(level);
        const prior = recordOf(before, level.id);
        set({
          progress,
          activeLevelId: level.id,
          lossStreaks: { ...get().lossStreaks, [level.id]: streak },
          lastResult: {
            levelId: level.id,
            matchId: g.matchId,
            outcome,
            stars: starsFor(level, outcome),
            previousStars: prior.stars,
            previousBestRounds: prior.bestRounds,
            newStickers: newlyUnlocked(before, progress, levels),
            unlockedSpeed: newlyUnlockedSpeed(before, progress, levels),
            nextLevelId: next !== undefined && unlockedLevels(progress, levels).has(next.id) ? next.id : null,
            lossStreak: streak,
          },
        });
      };

      return {
        progress: storage.load(),
        activeLevelId: null,
        lastResult: null,
        lossStreaks: {},

        startLevel(levelId) {
          const level = find(levelId);
          if (!level || !unlockedLevels(get().progress, levels).has(level.id)) return false;
          start(level);
          return true;
        },

        retry() {
          const g = game.getState();
          if (g.opponentId !== 'CAMPAIGN' || g.campaign === null) return false;
          g.reset();
          set({ lastResult: null });
          return true;
        },

        next() {
          const current = get().activeLevelId;
          const level = current === null ? undefined : find(current);
          const following = level === undefined ? undefined : after(level);
          if (!following || !unlockedLevels(get().progress, levels).has(following.id)) return false;
          start(following);
          return true;
        },

        startNext() {
          const id = currentLevelId(get().progress, levels) ?? levels[0]?.id;
          return id === undefined ? false : get().startLevel(id);
        },

        reset() {
          recordedMatch = -1;
          set({ progress: EMPTY_PROGRESS, activeLevelId: null, lastResult: null, lossStreaks: {} });
        },

        attach() {
          return game.subscribe((state, previous) => {
            // A belt edit on a campaign level (a fresh match, nothing played yet) is remembered at once, so coming back
            // later starts from it (requirement 7.6), not only after a finished match.
            const levelId = state.campaign?.levelId;
            if (
              state.opponentId === 'CAMPAIGN' &&
              levelId !== undefined &&
              previous.opponentId === 'CAMPAIGN' &&
              previous.campaign?.levelId === levelId &&
              state.matchId !== previous.matchId &&
              state.sim.turnNumber === 0
            ) {
              const belt = entriesOf(state.sim.species.PLAYER.belt);
              const saved = recordOf(get().progress, levelId).lastBelt;
              if (saved === null || saved.length !== belt.length || saved.some((e, i) => e.type !== belt[i]?.type || e.direction !== belt[i]?.direction)) {
                const progress = withLastBelt(get().progress, levelId, belt);
                storage.save(progress);
                set({ progress });
              }
            }
            if (state.playback === 'finished' && (previous.playback !== 'finished' || state.matchId !== previous.matchId)) onFinished(state);
            // Leaving the campaign (a preset, the sandbox, a lesson) drops the active level.
            if (state.opponentId !== 'CAMPAIGN' && previous.opponentId === 'CAMPAIGN') set({ activeLevelId: null, lastResult: null });
            // A campaign level put back from outside (the tutorial's Skip, D79) becomes the active level again.
            if (state.opponentId === 'CAMPAIGN' && state.campaign !== null && state.campaign.levelId !== get().activeLevelId) {
              set({ activeLevelId: state.campaign.levelId, lastResult: null });
            }
          });
        },
      };
    }),
  );
};

export type CampaignStore = ReturnType<typeof createCampaignStore>;
