import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

/** The two screens of the app. Sheets (settings, levels) are not screens; they sit over one of these. */
export type Screen = 'home' | 'game';

/**
 * Which screen is showing. UI-only state: it never imports or touches `useGameStore`, so changing screen
 * cannot reset, edit or advance a match (home-and-settings requirement 1.1). Pausing a running match on
 * `goHome()` is the shell's job, done by subscribing to this store, not here.
 */
export interface ScreenState {
  screen: Screen;
  goHome(): void;
  goGame(): void;
}

/** The app opens on the home screen every time it loads (requirement 1.2). */
export const createScreenStore = (initial: Screen = 'home') =>
  create<ScreenState>()(
    subscribeWithSelector((set, get) => ({
      screen: initial,
      goHome() {
        // Already there: no change and no notification to subscribers.
        if (get().screen !== 'home') set({ screen: 'home' });
      },
      goGame() {
        if (get().screen !== 'game') set({ screen: 'game' });
      },
    })),
  );

export const useScreenStore = createScreenStore();
