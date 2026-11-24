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
  getState(): { readonly screen: Screen; goHome(): void; goGame(): void; goAdventure(): void; goDaily(): void; goDarwin(): void };
  subscribe(listener: () => void): () => void;
}

export interface HistorySyncOptions {
  history: HistoryLike;
  window: PopStateWindowLike;
  screenStore: ScreenStoreLike;
  /**
   * The player pressed Back (or made the back gesture) on the game screen. The screen is still `game` and the
   * history has been put back, so nothing has happened yet: the caller shows the "go home?" modal (decision D45)
   * and calls `goHome()` on the screen store if the player confirms. Also called on Darwin 1961 while a game is in
   * progress (D130); `screen` says which.
   */
  onBackRequest(screen: 'game' | 'darwin'): void;
  /** True while Darwin 1961 has a game in progress, so Back there asks too (D130). Default: never. */
  darwinInProgress?: () => boolean;
}

type AppScreen = 'game' | 'adventure' | 'daily' | 'darwin';
type AppEntry = { readonly screen: AppScreen };

const entryFor = (screen: AppScreen): AppEntry => ({ screen });

const appEntryScreen = (state: unknown): AppScreen | null => {
  if (typeof state !== 'object' || state === null) return null;
  const screen = (state as { screen?: unknown }).screen;
  return screen === 'game' || screen === 'adventure' || screen === 'daily' || screen === 'darwin' ? screen : null;
};

/**
 * The only code that touches the History API (home-and-settings design section 4). There is no router and the
 * URL never changes. The app owns at most ONE history entry, on top of the home entry, and its state names the
 * screen showing (the game, the Adventure map or the Daily screen, decisions D94 and D100):
 *
 * - Leaving home for the game, the map or the Daily screen pushes that entry; moving between them replaces it; going
 *   home (the Home button or a confirmed Back) goes back one entry, so the stack does not grow with every trip.
 * - Back on the game screen is turned into a request (`onBackRequest`): the game entry is pushed again, so the
 *   player is still on the game screen and a stray gesture loses nothing (D45).
 * - Back on the Adventure map or the Daily screen goes home with no question: nothing can be lost there (D94, D100).
 * - Back on Darwin 1961 asks like the game screen while a game is in progress, and goes home otherwise (D130).
 * - Back on the home screen is left alone, so it leaves the site as usual.
 * - Forward onto the app entry (after going home) opens that screen again.
 *
 * Returns a function that detaches the listeners.
 */
export function startHistorySync({ history, window, screenStore, onBackRequest, darwinInProgress = () => false }: HistorySyncOptions): () => void {
  // True while our one entry sits at the top of the stack.
  let hasEntry = false;
  // True between our own `history.back()` and the `popstate` it causes, so that event is not taken for a gesture.
  let expectingPop = false;

  // A reload can leave our entry as the current one; the app always opens on home (D44), so clear it.
  if (appEntryScreen(history.state) !== null) history.replaceState(null, '');

  const syncFromScreen = (): void => {
    const { screen } = screenStore.getState();
    if (screen === 'home') {
      if (hasEntry && !expectingPop) {
        expectingPop = true;
        history.back();
      }
      return;
    }
    if (expectingPop) return; // the pop is on its way; the handler syncs again when it lands
    if (!hasEntry) {
      history.pushState(entryFor(screen), '');
      hasEntry = true;
    } else if (appEntryScreen(history.state) !== screen) {
      history.replaceState(entryFor(screen), '');
    }
  };

  const onPopState = (event: { readonly state: unknown }): void => {
    if (expectingPop) {
      // Our own back(): the screen is already home.
      expectingPop = false;
      hasEntry = false;
      // The player was quick and chose another screen before the event arrived: it needs its entry back.
      syncFromScreen();
      return;
    }
    const { screen, goGame, goAdventure, goDaily, goDarwin, goHome } = screenStore.getState();
    if (screen === 'game') {
      // The player went back out of the game entry. Restore it and ask first.
      history.pushState(entryFor('game'), '');
      hasEntry = true;
      onBackRequest('game');
    } else if (screen === 'darwin' && darwinInProgress()) {
      // The same for a Darwin game in progress (D130): restore the entry and ask.
      history.pushState(entryFor('darwin'), '');
      hasEntry = true;
      onBackRequest('darwin');
    } else if (screen === 'adventure' || screen === 'daily' || screen === 'darwin') {
      // Back on the map, the Daily screen or Darwin 1961 with no game: home, no question. Our entry is already gone.
      hasEntry = false;
      goHome();
    } else {
      // Forward onto our entry from the home screen.
      const forward = appEntryScreen(event.state);
      if (forward === null) return;
      hasEntry = true;
      if (forward === 'game') goGame();
      else if (forward === 'daily') goDaily();
      else if (forward === 'darwin') goDarwin();
      else goAdventure();
    }
  };

  const unsubscribe = screenStore.subscribe(syncFromScreen);
  window.addEventListener('popstate', onPopState);
  syncFromScreen(); // the store may already be off home

  return () => {
    unsubscribe();
    window.removeEventListener('popstate', onPopState);
  };
}
/** The development entry to Darwin 1961 until its home button lands (darwin-1961 task 9.1): `?darwin` in the address. */
export const wantsDarwinOnStart = (search: string): boolean => new URLSearchParams(search).has('darwin');
