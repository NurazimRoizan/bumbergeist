import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type { BeltEntry, SpeciesId, StartFacing } from '../core';
import type { GameStore, OpponentId } from '../store/useGameStore';
import { IDLE } from './tutorialReducer';
import type { TutorialState } from './tutorialReducer';
import { createTutorialStorage, NO_PROGRESS } from './tutorialStorage';
import type { TutorialProgress } from './tutorialStorage';

/**
 * What the player had before the course started, so skipping can put everything back (requirement 8.2, design
 * section 13.3). The sandbox's own settings are included because starting a lesson replaces the facings, start cells
 * and patience in the game store.
 */
export interface PreTutorial {
  /**
   * The sandbox when it was on the board, else null: a lesson or a daily puzzle is not put back, the next campaign level
   * is (D115). The campaign level that was on the board (`campaign`) is put back first.
   */
  readonly opponent: OpponentId | null;
  /** The campaign level that was on the board (D79), put back instead of `opponent` when set. */
  readonly campaign: GameStore['campaign'];
  readonly playerBelt: readonly BeltEntry[];
  readonly customEnemyBelt: readonly BeltEntry[];
  readonly facing: Readonly<Record<SpeciesId, StartFacing>>;
  readonly startHead: Readonly<Record<SpeciesId, number | null>>;
  readonly patience: Readonly<Record<SpeciesId, number>>;
  readonly editTarget: SpeciesId;
  /** True once the lesson was won: the belt then stays as the lesson left it, and only the opponent goes back. */
  readonly finished: boolean;
}

export interface TutorialStoreState {
  /** The state machine of the lesson being played (or idle, done, skipped). */
  readonly run: TutorialState;
  /** Which lessons were finished or skipped, saved in `bumbergeist.tutorial`. */
  readonly progress: TutorialProgress;
  /** Null when no course is under way. */
  readonly snapshot: PreTutorial | null;
}

/** The tutorial's own small store (requirement 5.5): it is not part of `useGameStore`. */
export const createTutorialStore = (progress: TutorialProgress = NO_PROGRESS) =>
  create<TutorialStoreState>()(subscribeWithSelector<TutorialStoreState>(() => ({ run: IDLE, progress, snapshot: null })));

export type TutorialStore = ReturnType<typeof createTutorialStore>;

/** The app's tutorial store, loaded from storage once at startup (nothing done when missing or broken). */
export const useTutorialStore: TutorialStore = createTutorialStore(createTutorialStorage().load());
