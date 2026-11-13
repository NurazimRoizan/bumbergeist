import { afterEach, describe, expect, it } from 'vitest';
import { BATH_LIGHT, SPOOKY_DARK } from '../ui/theme/palettes';
import { createThemeStore, getPalette, getTheme, useThemeStore } from './themeStore';
import { useGameStore } from './useGameStore';

describe('createThemeStore', () => {
  it('starts in dark mode at epoch 0 (decision D11)', () => {
    const store = createThemeStore();
    expect(store.getState().themeId).toBe('spooky-dark');
    expect(store.getState().themeEpoch).toBe(0);
  });

  it('can start in a given theme', () => {
    expect(createThemeStore('bath-light').getState().themeId).toBe('bath-light');
  });

  it('toggles between the two themes and bumps the epoch each time', () => {
    const store = createThemeStore();
    store.getState().toggleTheme();
    expect(store.getState()).toMatchObject({ themeId: 'bath-light', themeEpoch: 1 });
    store.getState().toggleTheme();
    expect(store.getState()).toMatchObject({ themeId: 'spooky-dark', themeEpoch: 2 });
  });

  it('setTheme changes the theme and bumps the epoch', () => {
    const store = createThemeStore();
    store.getState().setTheme('bath-light');
    expect(store.getState()).toMatchObject({ themeId: 'bath-light', themeEpoch: 1 });
  });

  it('setTheme with the current theme is a no-op: no epoch bump and no notification', () => {
    const store = createThemeStore();
    let notifications = 0;
    store.subscribe(() => {
      notifications += 1;
    });
    store.getState().setTheme('spooky-dark');
    expect(store.getState().themeEpoch).toBe(0);
    expect(notifications).toBe(0);
  });

  it('lets non-React code subscribe to the epoch with a selector', () => {
    const store = createThemeStore();
    const seen: number[] = [];
    store.subscribe(
      (s) => s.themeEpoch,
      (epoch) => {
        seen.push(epoch);
      },
    );
    store.getState().toggleTheme();
    store.getState().toggleTheme();
    expect(seen).toEqual([1, 2]);
  });
});

describe('the shared theme store', () => {
  afterEach(() => {
    useThemeStore.setState({ themeId: 'spooky-dark', themeEpoch: 0 });
  });

  it('getTheme and getPalette follow the active theme', () => {
    expect(getTheme().id).toBe('spooky-dark');
    expect(getPalette()).toBe(SPOOKY_DARK);
    useThemeStore.getState().setTheme('bath-light');
    expect(getTheme().id).toBe('bath-light');
    expect(getPalette()).toBe(BATH_LIGHT);
  });

  it('never touches the game store (requirement 2.8)', () => {
    const before = useGameStore.getState();
    let gameNotifications = 0;
    const unsubscribe = useGameStore.subscribe(() => {
      gameNotifications += 1;
    });
    useThemeStore.getState().toggleTheme();
    useThemeStore.getState().toggleTheme();
    useThemeStore.getState().setTheme('bath-light');
    unsubscribe();
    expect(gameNotifications).toBe(0);
    expect(useGameStore.getState()).toBe(before);
  });
});
