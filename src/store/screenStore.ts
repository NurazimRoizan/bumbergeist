import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

/** The screens of the app: home, the game, the Adventure map (campaign), the Daily screen and Darwin 1961. Sheets (settings, lessons, a level card) are not screens; they sit over one. */
export type Screen = 'home' | 'game' | 'adventure' | 'daily' | 'darwin';

/**
 * Which screen is showing. UI-only state: it never imports or touches `useGameStore`, so changing screen
 * cannot reset, edit or advance a match (home-and-settings requirement 1.1). Pausing a running match on
 * `goHome()` is the shell's job, done by subscribing to this store, not here.
 */
export interface ScreenState {
  screen: Screen;
  goHome(): void;
  goGame(): void;
  /** The Adventure map (campaign requirement 6.1). */
  goAdventure(): void;
  /** The Daily screen (daily-puzzle requirement 4.2, D100). */
  goDaily(): void;
  /** The Darwin 1961 screen (darwin-1961 requirement 1.2). */
  goDarwin(): void;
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
      goAdventure() {
        if (get().screen !== 'adventure') set({ screen: 'adventure' });
      },
      goDaily() {
        if (get().screen !== 'daily') set({ screen: 'daily' });
      },
      goDarwin() {
        if (get().screen !== 'darwin') set({ screen: 'darwin' });
      },
    })),
  );

export const useScreenStore = createScreenStore();
