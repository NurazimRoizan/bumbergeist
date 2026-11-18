import { afterEach, describe, expect, it, vi } from 'vitest';
import { isGameScreenHidden, isPageIdle, onPageIdleChange, setGameScreenHidden } from './pageActivity';

afterEach(() => setGameScreenHidden(false));

describe('pageActivity', () => {
  it('is active until the home screen covers the game screen', () => {
    expect(isGameScreenHidden()).toBe(false);
    expect(isPageIdle()).toBe(false);
    setGameScreenHidden(true);
    expect(isGameScreenHidden()).toBe(true);
    expect(isPageIdle()).toBe(true);
    setGameScreenHidden(false);
    expect(isPageIdle()).toBe(false);
  });

  it('notifies listeners on a real change only', () => {
    const listener = vi.fn();
    const stop = onPageIdleChange(listener);
    setGameScreenHidden(false);
    expect(listener).not.toHaveBeenCalled();
    setGameScreenHidden(true);
    setGameScreenHidden(true);
    setGameScreenHidden(false);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
  });

  it('stops notifying after unsubscribe', () => {
    const listener = vi.fn();
    onPageIdleChange(listener)();
    setGameScreenHidden(true);
    expect(listener).not.toHaveBeenCalled();
  });
});
