import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClock } from './clock';
import { attachPlaybackLifecycle, type VisibilityDocLike } from './lifecycle';
import { createGameStore } from './useGameStore';

const fakeDoc = () => {
  const listeners = new Set<() => void>();
  const doc: VisibilityDocLike & { hidden: boolean; fire(): void; count(): number } = {
    hidden: false,
    addEventListener: (_t, l) => void listeners.add(l),
    removeEventListener: (_t, l) => void listeners.delete(l),
    fire: () => listeners.forEach((l) => l()),
    count: () => listeners.size,
  };
  return doc;
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('attachPlaybackLifecycle', () => {
  it('pauses a playing match when the tab becomes hidden', () => {
    const store = createGameStore(createClock());
    const doc = fakeDoc();
    const detach = attachPlaybackLifecycle(store, doc);
    store.getState().play();
    doc.hidden = true;
    doc.fire();
    expect(store.getState().playback).toBe('paused');
    expect(vi.getTimerCount()).toBe(0);
    detach();
  });

  it('does nothing when the tab becomes visible again or the match is not playing', () => {
    const store = createGameStore(createClock());
    const doc = fakeDoc();
    const detach = attachPlaybackLifecycle(store, doc);
    doc.hidden = true;
    doc.fire(); // idle: ignored
    expect(store.getState().playback).toBe('idle');
    store.getState().play();
    doc.hidden = false;
    doc.fire(); // visible: keeps playing
    expect(store.getState().playback).toBe('playing');
    detach();
  });

  it('detaching removes the listener, pauses and stops the clock (no ticks after unmount)', () => {
    const store = createGameStore(createClock());
    const doc = fakeDoc();
    const detach = attachPlaybackLifecycle(store, doc);
    expect(doc.count()).toBe(1);
    store.getState().play();
    vi.advanceTimersByTime(600);
    detach();
    expect(doc.count()).toBe(0);
    expect(store.getState().playback).toBe('paused');
    const seq = store.getState().published?.seq;
    vi.advanceTimersByTime(10_000);
    expect(store.getState().published?.seq).toBe(seq);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('detaching an idle match leaves it idle', () => {
    const store = createGameStore(createClock());
    attachPlaybackLifecycle(store, fakeDoc())();
    expect(store.getState().playback).toBe('idle');
  });
});
