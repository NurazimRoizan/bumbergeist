import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type { BeltEntry, SimulationState } from '../core';
import { entriesOf } from '../core';
import { outcomeOf } from '../campaign/campaignStore';
import { starsFor } from '../campaign/stars';
import type { MatchOutcome, Stars } from '../campaign/stars';
import type { LessonMatch } from '../store/lessonMatch';
import type { ActiveOpponentId, PlaybackState } from '../store/useGameStore';
import type { DailyClock } from './clock';
import type { DailyStorage } from './dailyStorage';
import { EMPTY_DAILY_STATE } from './dailyStorage';
import { dateKey, dayNumber } from './dates';
import type { LocalDate } from './dates';
import { puzzleForDay } from './pool';
import { beltFollowsRules, puzzleToLevel } from './puzzle';
import type { DailyPuzzle, DailyRules } from './puzzle';
import { applyLastSeen, currentStreak, recordWin } from './streak';
import type { DailyState } from './types';

/**
 * The daily puzzle's own store (daily-puzzle task 4.1, decisions D97, D98, D107, D108): today's puzzle, whether it was
 * played or won, the streak, and the result of the last finished daily match. It watches the game store and records a
 * result once per finished match, then saves. It starts the puzzle through the game store's `selectDailyPuzzle`.
 * There is no hint (D107) and no reward beyond the streak and the stars (D108). No React, no audio, no screens:
 * callers play sounds after the edit and change screens themselves.
 */

/** The slice of the game store this store uses. */
export interface DailyGameLike {
  getState(): {
    readonly opponentId: ActiveOpponentId;
    readonly daily: { readonly puzzleId: string; readonly match: LessonMatch; readonly rules: DailyRules } | null;
    readonly playback: PlaybackState;
    readonly matchId: number;
    readonly sim: SimulationState;
    selectDailyPuzzle(match: LessonMatch, playerBelt: readonly BeltEntry[], puzzleId: string, rules: DailyRules): void;
    reset(): void;
  };
  subscribe(listener: (state: DailyGameState, previous: DailyGameState) => void): () => void;
}
type DailyGameState = ReturnType<DailyGameLike['getState']>;

/** Today's puzzle as the player sees it: not tried, tried and not won, or won. */
export type DailyStatus = 'new' | 'tried' | 'won';

/** What happened in the last finished daily match (the winner banner reads it, task 5.2). */
export interface DailyRunResult {
  readonly puzzleId: string;
  readonly matchId: number;
  readonly outcome: MatchOutcome;
  /** Stars for this match. */
  readonly stars: Stars;
  readonly won: boolean;
  /** True when this match is the first win of the day (it is the one that moved the streak). */
  readonly firstWin: boolean;
  /** The streak shown after this match. */
  readonly streak: number;
}

export interface DailyStoreState {
  /** What is saved: the streak, the history and today's attempt. */
  readonly saved: DailyState;
  /** The player's today: the later of the device date and the latest date seen. */
  readonly today: LocalDate;
  /** Today's puzzle; null only when the pool is empty. */
  readonly puzzle: DailyPuzzle | null;
  readonly status: DailyStatus;
  /** The streak to show today (`currentStreak`). */
  readonly streak: number;
  readonly lastResult: DailyRunResult | null;

  /** Starts today's puzzle with the remembered belt (or its start belt). False when there is no puzzle. */
  start(): boolean;
  /** Plays the daily puzzle on the board again with the same belt (Try again). False when none is on the board. */
  retry(): boolean;
  /** Reads the device date again (midnight, coming back to the tab). A new date drops yesterday's attempt. */
  refresh(): void;
  /** Back to no streak and no attempt (Reset saved data); does not save. */
  reset(): void;
  /** Watches the game store and the date; returns the function that stops both. Call once at startup. */
  attach(): () => void;
}

export interface DailyDeps {
  readonly game: DailyGameLike;
  readonly storage: DailyStorage;
  readonly clock: Pick<DailyClock, 'today' | 'watch'>;
  readonly pool: readonly DailyPuzzle[];
}

type Derived = Pick<DailyStoreState, 'saved' | 'today' | 'puzzle' | 'status' | 'streak'>;

const sameBelt = (a: readonly BeltEntry[] | null, b: readonly BeltEntry[]): boolean =>
  a !== null && a.length === b.length && a.every((e, i) => e.type === b[i]?.type && e.direction === b[i]?.direction);

export const createDailyStore = ({ game, storage, clock, pool }: DailyDeps) => {
  /** The last match id recorded, so a finished match is counted once. */
  let recordedMatch = -1;

  const statusOf = (saved: DailyState, today: LocalDate): DailyStatus => {
    const attempt = saved.today;
    if (attempt === null || attempt.date !== dateKey(today)) return 'new';
    if (attempt.won) return 'won';
    return attempt.attempts > 0 || attempt.belt !== null ? 'tried' : 'new';
  };

  /** Everything the screens read, worked out from the saved state and the date. */
  const derive = (saved: DailyState, today: LocalDate): Derived => ({
    saved,
    today,
    puzzle: puzzleForDay(pool, dayNumber(today)),
    status: statusOf(saved, today),
    streak: currentStreak(saved, today),
  });

  /** The saved state for the player's today: the date moves forward, and an attempt from another date is dropped. */
  const settle = (state: DailyState, device: LocalDate): { readonly saved: DailyState; readonly today: LocalDate } => {
    const seen = applyLastSeen(state, device);
    // `applyLastSeen` hands back the same object when nothing moved; keep that, so a caller can tell nothing changed.
    const moved: DailyState = seen.state === state ? state : { ...state, ...seen.state };
    const stale = moved.today !== null && moved.today.date !== dateKey(seen.today);
    return { saved: stale ? { ...moved, today: null } : moved, today: seen.today };
  };

  const loaded = storage.load();
  const initial = settle(loaded, clock.today());
  if (initial.saved !== loaded) storage.save(initial.saved);

  return create<DailyStoreState>()(
    subscribeWithSelector((set, get) => {
      const commit = (saved: DailyState, today: LocalDate = get().today): void => {
        storage.save(saved);
        set(derive(saved, today));
      };

      const onFinished = (g: DailyGameState): void => {
        const { puzzle, today, saved } = get();
        if (g.opponentId !== 'DAILY' || g.daily === null || puzzle === null || g.matchId === recordedMatch) return;
        // A puzzle from yesterday that ends after midnight is not today's: it counts for nothing.
        if (g.daily.puzzleId !== puzzle.id) return;
        recordedMatch = g.matchId;
        const outcome = outcomeOf(g.sim);
        const won = outcome.winner === 'PLAYER';
        const stars = starsFor(puzzleToLevel(puzzle), outcome);
        const key = dateKey(today);
        const before = saved.today !== null && saved.today.date === key ? saved.today : { date: key, belt: null, attempts: 0, won: false };
        const attempt = { date: key, belt: outcome.belt, attempts: won ? before.attempts : before.attempts + 1, won: before.won || won };

        let next: DailyState = { ...saved, today: attempt };
        let firstWin = false;
        if (won && stars > 0) {
          const streakState = recordWin(saved, today, { stars: stars as 1 | 2 | 3, rounds: outcome.rounds, length: outcome.belt.length });
          firstWin = streakState !== saved;
          next = { ...saved, ...streakState, today: attempt };
        }
        commit(next);
        set({
          lastResult: { puzzleId: puzzle.id, matchId: g.matchId, outcome, stars, won, firstWin, streak: get().streak },
        });
      };

      /** The belt to start with: the one remembered for today when it still keeps the rules, else the start belt. */
      const beltFor = (puzzle: DailyPuzzle): readonly BeltEntry[] => {
        const { saved, today } = get();
        const kept = saved.today !== null && saved.today.date === dateKey(today) ? saved.today.belt : null;
        return kept !== null && beltFollowsRules(kept, puzzle.rules) ? kept : puzzle.startBelt;
      };

      return {
        ...derive(initial.saved, initial.today),
        lastResult: null,

        start() {
          const { puzzle } = get();
          if (puzzle === null) return false;
          game.getState().selectDailyPuzzle(puzzle.match, beltFor(puzzle), puzzle.id, puzzle.rules);
          const g = game.getState();
          if (g.opponentId !== 'DAILY' || g.daily?.puzzleId !== puzzle.id) return false;
          set({ lastResult: null });
          return true;
        },

        retry() {
          const g = game.getState();
          if (g.opponentId !== 'DAILY' || g.daily === null) return false;
          g.reset();
          set({ lastResult: null });
          return true;
        },

        refresh() {
          const { saved, today } = settle(get().saved, clock.today());
          const changed = saved !== get().saved || dateKey(today) !== dateKey(get().today);
          if (!changed) return;
          commit(saved, today);
        },

        reset() {
          recordedMatch = -1;
          set({ ...derive(EMPTY_DAILY_STATE, clock.today()), lastResult: null });
        },

        attach() {
          const stopClock = clock.watch(() => get().refresh());
          get().refresh();
          const stopGame = game.subscribe((state, previous) => {
            const puzzle = get().puzzle;
            // A belt edit on today's puzzle (a fresh match, nothing played yet) is remembered at once, so coming back
            // later starts from it, not only after a finished match.
            if (
              state.opponentId === 'DAILY' &&
              previous.opponentId === 'DAILY' &&
              state.daily !== null &&
              puzzle !== null &&
              state.daily.puzzleId === puzzle.id &&
              previous.daily?.puzzleId === state.daily.puzzleId &&
              state.matchId !== previous.matchId &&
              state.sim.turnNumber === 0
            ) {
              const belt = entriesOf(state.sim.species.PLAYER.belt);
              const { saved, today } = get();
              const key = dateKey(today);
              const attempt = saved.today !== null && saved.today.date === key ? saved.today : { date: key, belt: null, attempts: 0, won: false };
              if (!sameBelt(attempt.belt, belt)) commit({ ...saved, today: { ...attempt, belt } });
            }
            if (state.playback === 'finished' && (previous.playback !== 'finished' || state.matchId !== previous.matchId)) onFinished(state);
            // Leaving the daily puzzle (a level, the sandbox, a lesson) drops the last result.
            if (state.opponentId !== 'DAILY' && previous.opponentId === 'DAILY') set({ lastResult: null });
          });
          return () => {
            stopClock();
            stopGame();
          };
        },
      };
    }),
  );
};

export type DailyStore = ReturnType<typeof createDailyStore>;
