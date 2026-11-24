import { describe, expect, it, vi } from 'vitest';
import { createScreenStore } from '../../store/screenStore';
import { startHistorySync, wantsDarwinOnStart } from './historySync';

/**
 * A fake browser history. Like the real one, `back()` and `forward()` change the current entry at once but
 * `popstate` arrives later: tests call `settle()` to deliver the queued events.
 */
function createFakeBrowser(initialState: unknown = null) {
  const entries: unknown[] = ['start-page', initialState]; // entry 0 is the page the player came from
  let index = 1;
  const queued: Array<{ readonly state: unknown }> = [];
  let listener: ((event: { readonly state: unknown }) => void) | null = null;

  const history = {
    get state() {
      return entries[index];
    },
    pushState(state: unknown) {
      entries.length = index + 1; // pushing drops the forward entries
      entries.push(state);
      index += 1;
    },
    replaceState(state: unknown) {
      entries[index] = state;
    },
    back() {
      if (index > 0) {
        index -= 1;
        queued.push({ state: entries[index] });
      }
    },
  };
  const win = {
    addEventListener: (_type: 'popstate', l: (event: { readonly state: unknown }) => void) => {
      listener = l;
    },
    removeEventListener: () => {
      listener = null;
    },
  };
  return {
    history,
    win,
    /** The player presses Back or makes the back gesture. */
    userBack: () => history.back(),
    userForward() {
      if (index < entries.length - 1) {
        index += 1;
        queued.push({ state: entries[index] });
      }
    },
    settle() {
      for (const event of queued.splice(0)) listener?.(event);
    },
    get index() {
      return index;
    },
    get length() {
      return entries.length;
    },
    get left() {
      return index === 0; // went back to the page before the game
    },
  };
}

function setup(initialState: unknown = null) {
  const browser = createFakeBrowser(initialState);
  const screenStore = createScreenStore();
  const onBackRequest = vi.fn();
  const stop = startHistorySync({ history: browser.history, window: browser.win, screenStore, onBackRequest });
  return { browser, screenStore, onBackRequest, stop };
}

describe('startHistorySync', () => {
  it('pushes one entry when the game screen opens, and not again for the same screen', () => {
    const { browser, screenStore } = setup();
    expect(browser.length).toBe(2);
    screenStore.getState().goGame();
    screenStore.getState().goGame();
    expect(browser.length).toBe(3);
    expect(browser.history.state).toEqual({ screen: 'game' });
  });

  it('Back on the game screen asks first and keeps the player on the game (D45)', () => {
    const { browser, screenStore, onBackRequest } = setup();
    screenStore.getState().goGame();
    browser.userBack();
    browser.settle();
    expect(onBackRequest).toHaveBeenCalledTimes(1);
    expect(screenStore.getState().screen).toBe('game');
    expect(browser.history.state).toEqual({ screen: 'game' }); // the entry is back, so Back can ask again
    expect(browser.index).toBe(2);
  });

  it('asks again on every Back', () => {
    const { browser, screenStore, onBackRequest } = setup();
    screenStore.getState().goGame();
    browser.userBack();
    browser.settle();
    browser.userBack();
    browser.settle();
    expect(onBackRequest).toHaveBeenCalledTimes(2);
    expect(screenStore.getState().screen).toBe('game');
  });

  it('a confirmed Back (goHome after the request) returns to the home entry, and a further Back leaves', () => {
    const { browser, screenStore } = setup();
    screenStore.getState().goGame();
    browser.userBack();
    browser.settle();
    screenStore.getState().goHome(); // the player pressed "Yes" in the modal
    browser.settle();
    expect(screenStore.getState().screen).toBe('home');
    expect(browser.index).toBe(1);
    browser.userBack();
    browser.settle();
    expect(browser.left).toBe(true);
  });

  it('the Home button goes back one entry without asking', () => {
    const { browser, screenStore, onBackRequest } = setup();
    screenStore.getState().goGame();
    screenStore.getState().goHome();
    browser.settle();
    expect(onBackRequest).not.toHaveBeenCalled();
    expect(browser.index).toBe(1);
    expect(screenStore.getState().screen).toBe('home');
  });

  it('game, Home, game, Back: the stack does not grow with trips and Back asks', () => {
    const { browser, screenStore, onBackRequest } = setup();
    for (let i = 0; i < 3; i++) {
      screenStore.getState().goGame();
      screenStore.getState().goHome();
      browser.settle();
    }
    screenStore.getState().goGame();
    expect(browser.length).toBe(3);
    browser.userBack();
    browser.settle();
    expect(onBackRequest).toHaveBeenCalledTimes(1);
    expect(screenStore.getState().screen).toBe('game');
  });

  it('Back on the home screen is left alone', () => {
    const { browser, screenStore, onBackRequest } = setup();
    browser.userBack();
    browser.settle();
    expect(onBackRequest).not.toHaveBeenCalled();
    expect(screenStore.getState().screen).toBe('home');
    expect(browser.left).toBe(true);
  });

  it('Forward onto the game entry after the Home button opens the game again', () => {
    const { browser, screenStore, onBackRequest } = setup();
    screenStore.getState().goGame();
    screenStore.getState().goHome();
    browser.settle();
    browser.userForward();
    browser.settle();
    expect(screenStore.getState().screen).toBe('game');
    expect(onBackRequest).not.toHaveBeenCalled();
    expect(browser.length).toBe(3); // no extra entry pushed
    browser.userBack();
    browser.settle();
    expect(onBackRequest).toHaveBeenCalledTimes(1);
  });

  it('choosing the game again before the Home pop arrives still ends with a game entry', () => {
    const { browser, screenStore, onBackRequest } = setup();
    screenStore.getState().goGame();
    screenStore.getState().goHome();
    screenStore.getState().goGame(); // before settle()
    browser.settle();
    expect(screenStore.getState().screen).toBe('game');
    expect(browser.history.state).toEqual({ screen: 'game' });
    browser.userBack();
    browser.settle();
    expect(onBackRequest).toHaveBeenCalledTimes(1);
  });

  it('clears a game entry left by a reload, since the app opens on home (D44)', () => {
    const { browser } = setup({ screen: 'game' });
    expect(browser.history.state).toBeNull();
  });

  it('the Adventure map has one entry; Back on it goes home with no question (D94)', () => {
    const { browser, screenStore, onBackRequest } = setup();
    screenStore.getState().goAdventure();
    expect(browser.length).toBe(3);
    expect(browser.history.state).toEqual({ screen: 'adventure' });
    browser.userBack();
    browser.settle();
    expect(screenStore.getState().screen).toBe('home');
    expect(onBackRequest).not.toHaveBeenCalled();
    expect(browser.index).toBe(1);
  });

  it('the Daily screen has one entry; Back on it goes home with no question, and Forward opens it again (D100)', () => {
    const { browser, screenStore, onBackRequest } = setup();
    screenStore.getState().goDaily();
    expect(browser.length).toBe(3);
    expect(browser.history.state).toEqual({ screen: 'daily' });
    browser.userBack();
    browser.settle();
    expect(screenStore.getState().screen).toBe('home');
    expect(onBackRequest).not.toHaveBeenCalled();
    expect(browser.index).toBe(1);
    browser.userForward();
    browser.settle();
    expect(screenStore.getState().screen).toBe('daily');
  });

  it('Darwin 1961 has one entry; Back with no game in progress goes home with no question, and Forward opens it again', () => {
    const { browser, screenStore, onBackRequest } = setup();
    screenStore.getState().goDarwin();
    expect(browser.length).toBe(3);
    expect(browser.history.state).toEqual({ screen: 'darwin' });
    browser.userBack();
    browser.settle();
    expect(screenStore.getState().screen).toBe('home');
    expect(onBackRequest).not.toHaveBeenCalled();
    browser.userForward();
    browser.settle();
    expect(screenStore.getState().screen).toBe('darwin');
  });

  it('Back on Darwin 1961 asks while a game is in progress, and keeps the entry (D130)', () => {
    const browser = createFakeBrowser();
    const screenStore = createScreenStore();
    const onBackRequest = vi.fn();
    let inProgress = true;
    startHistorySync({ history: browser.history, window: browser.win, screenStore, onBackRequest, darwinInProgress: () => inProgress });
    screenStore.getState().goDarwin();
    browser.userBack();
    browser.settle();
    expect(onBackRequest).toHaveBeenCalledWith('darwin');
    expect(screenStore.getState().screen).toBe('darwin');
    expect(browser.history.state).toEqual({ screen: 'darwin' });
    inProgress = false;
    browser.userBack();
    browser.settle();
    expect(screenStore.getState().screen).toBe('home');
    expect(onBackRequest).toHaveBeenCalledTimes(1);
  });

  it('opens Darwin 1961 at start only with ?darwin in the address', () => {
    expect(wantsDarwinOnStart('?darwin')).toBe(true);
    expect(wantsDarwinOnStart('?a=1&darwin=')).toBe(true);
    expect(wantsDarwinOnStart('')).toBe(false);
    expect(wantsDarwinOnStart('?darwinx')).toBe(false);
  });

  it('daily, game, daily: one entry that follows the screen, and Back on the game still asks', () => {
    const { browser, screenStore, onBackRequest } = setup();
    screenStore.getState().goDaily();
    screenStore.getState().goGame();
    expect(browser.length).toBe(3);
    expect(browser.history.state).toEqual({ screen: 'game' });
    browser.userBack();
    browser.settle();
    expect(onBackRequest).toHaveBeenCalledTimes(1);
    screenStore.getState().goDaily(); // the header's level button while a daily puzzle is on the board
    expect(browser.history.state).toEqual({ screen: 'daily' });
    expect(browser.index).toBe(2);
  });

  it('map, game, map: one entry that follows the screen, and Back on the game still asks', () => {
    const { browser, screenStore, onBackRequest } = setup();
    screenStore.getState().goAdventure();
    screenStore.getState().goGame();
    expect(browser.length).toBe(3);
    expect(browser.history.state).toEqual({ screen: 'game' });
    browser.userBack();
    browser.settle();
    expect(onBackRequest).toHaveBeenCalledTimes(1);
    expect(screenStore.getState().screen).toBe('game');
    screenStore.getState().goAdventure(); // the header's level button
    expect(browser.history.state).toEqual({ screen: 'adventure' });
    expect(browser.index).toBe(2);
    browser.userBack();
    browser.settle();
    expect(screenStore.getState().screen).toBe('home');
    expect(browser.index).toBe(1);
  });

  it('the map Home button goes back one entry, and Forward opens the map again', () => {
    const { browser, screenStore } = setup();
    screenStore.getState().goAdventure();
    screenStore.getState().goHome();
    browser.settle();
    expect(browser.index).toBe(1);
    browser.userForward();
    browser.settle();
    expect(screenStore.getState().screen).toBe('adventure');
    expect(browser.length).toBe(3);
  });

  it('clears an Adventure entry left by a reload', () => {
    const { browser } = setup({ screen: 'adventure' });
    expect(browser.history.state).toBeNull();
  });
  it('the stop function detaches the listener and the subscription', () => {
    const { browser, screenStore, onBackRequest, stop } = setup();
    stop();
    screenStore.getState().goGame();
    expect(browser.length).toBe(2); // nothing pushed
    browser.userBack();
    browser.settle();
    expect(onBackRequest).not.toHaveBeenCalled();
  });
});
