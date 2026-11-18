import type { Screen } from '../../store/screenStore';

/** The slice of `window.history` this module uses. */
export interface HistoryLike {
  readonly state: unknown;
  pushState(state: unknown, unused: string): void;
  replaceState(state: unknown, unused: string): void;
  back(): void;
}

/** The slice of `window` this module uses. */
export interface PopStateWindowLike {
  addEventListener(type: 'popstate', listener: (event: { readonly state: unknown }) => void): void;
  removeEventListener(type: 'popstate', listener: (event: { readonly state: unknown }) => void): void;
}

/** The slice of the screen store this module uses. */
export interface ScreenStoreLike {
  getState(): { readonly screen: Screen; goHome(): void; goGame(): void };
  subscribe(listener: () => void): () => void;
}

export interface HistorySyncOptions {
  history: HistoryLike;
  window: PopStateWindowLike;
  screenStore: ScreenStoreLike;
  /**
   * The player pressed Back (or made the back gesture) on the game screen. The screen is still `game` and the
   * history has been put back, so nothing has happened yet: the caller shows the "go home?" modal (decision D45)
   * and calls `goHome()` on the screen store if the player confirms.
   */
  onBackRequest(): void;
}

const GAME_ENTRY = { screen: 'game' } as const;

const isGameEntry = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && (state as { screen?: unknown }).screen === 'game';

/**
 * The only code that touches the History API (home-and-settings design section 4). There is no router and the
 * URL never changes:
 *
 * - Entering the game screen pushes one history entry; leaving it by the Home button or a confirmed Back goes
 *   back one entry, so the stack does not grow with every trip.
 * - Back on the game screen is turned into a request (`onBackRequest`): the game entry is pushed again, so the
 *   player is still on the game screen and a stray gesture loses nothing (D45).
 * - Back on the home screen is left alone, so it leaves the site as usual.
 * - Forward onto a game entry (after the Home button) enters the game screen again.
 *
 * Returns a function that detaches the listeners.
 */
export function startHistorySync({ history, window, screenStore, onBackRequest }: HistorySyncOptions): () => void {
  // True while one game entry sits at the top of the stack on our account.
  let hasGameEntry = false;
  // True between our own `history.back()` and the `popstate` it causes, so that event is not taken for a gesture.
  let expectingPop = false;

  // A reload can leave a game entry as the current one; the app always opens on home (D44), so clear it.
  if (isGameEntry(history.state)) history.replaceState(null, '');

  const syncFromScreen = (): void => {
    const { screen } = screenStore.getState();
    if (screen === 'game' && !hasGameEntry) {
      history.pushState(GAME_ENTRY, '');
      hasGameEntry = true;
    } else if (screen === 'home' && hasGameEntry && !expectingPop) {
      expectingPop = true;
      history.back();
    }
  };

  const onPopState = (event: { readonly state: unknown }): void => {
    if (expectingPop) {
      // Our own back(): the screen is already home.
      expectingPop = false;
      hasGameEntry = false;
      // The player was quick and chose the game again before the event arrived: it needs its entry back.
      syncFromScreen();
      return;
    }
    const { screen, goGame } = screenStore.getState();
    if (screen === 'game') {
      // The player went back out of the game entry. Restore it and ask first.
      history.pushState(GAME_ENTRY, '');
      hasGameEntry = true;
      onBackRequest();
    } else if (isGameEntry(event.state)) {
      // Forward onto the game entry from the home screen.
      hasGameEntry = true;
      goGame();
    }
  };

  const unsubscribe = screenStore.subscribe(syncFromScreen);
  window.addEventListener('popstate', onPopState);
  syncFromScreen(); // the store may already be on `game`

  return () => {
    unsubscribe();
    window.removeEventListener('popstate', onPopState);
  };
}
