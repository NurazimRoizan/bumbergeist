import { describe, expect, it, vi } from 'vitest';
import { createScreenStore, useScreenStore } from './screenStore';
import { useGameStore } from './useGameStore';

describe('createScreenStore', () => {
  it('starts on the home screen', () => {
    expect(createScreenStore().getState().screen).toBe('home');
  });

  it('can start on a given screen', () => {
    expect(createScreenStore('game').getState().screen).toBe('game');
  });

  it('goGame and goHome switch the screen', () => {
    const store = createScreenStore();
    store.getState().goGame();
    expect(store.getState().screen).toBe('game');
    store.getState().goHome();
    expect(store.getState().screen).toBe('home');
  });

  it('goDarwin opens Darwin 1961, and does not notify when already there', () => {
    const store = createScreenStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().goDarwin();
    store.getState().goDarwin();
    expect(store.getState().screen).toBe('darwin');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('goDaily opens the Daily screen, and does not notify when already there', () => {
    const store = createScreenStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().goDaily();
    store.getState().goDaily();
    expect(store.getState().screen).toBe('daily');
    expect(listener).toHaveBeenCalledTimes(1);
    store.getState().goHome();
    expect(store.getState().screen).toBe('home');
  });

  it('does not notify subscribers when the screen does not change', () => {
    const store = createScreenStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.getState().goHome();
    expect(listener).not.toHaveBeenCalled();
    store.getState().goGame();
    store.getState().goGame();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('can be observed by selector', () => {
    const store = createScreenStore();
    const seen: string[] = [];
    store.subscribe(
      (s) => s.screen,
      (screen) => seen.push(screen),
    );
    store.getState().goGame();
    store.getState().goHome();
    expect(seen).toEqual(['game', 'home']);
  });

  it('the shared store starts on home', () => {
    expect(useScreenStore.getState().screen).toBe('home');
  });

  it('never touches the game store (requirement 1.1)', () => {
    const store = createScreenStore();
    const before = useGameStore.getState();
    store.getState().goGame();
    store.getState().goHome();
    store.getState().goGame();
    expect(useGameStore.getState()).toBe(before);
  });
});
