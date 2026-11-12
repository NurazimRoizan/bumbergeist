import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClock, type ClockTimer } from './clock';

describe('createClock (fake timers)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('ticks at the requested interval', () => {
    const clock = createClock();
    const onTick = vi.fn();
    clock.start(600, onTick);
    expect(clock.isRunning()).toBe(true);
    vi.advanceTimersByTime(599);
    expect(onTick).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onTick).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1200);
    expect(onTick).toHaveBeenCalledTimes(3);
    clock.stop();
  });

  it('stop halts ticks and is idempotent', () => {
    const clock = createClock();
    const onTick = vi.fn();
    clock.start(100, onTick);
    vi.advanceTimersByTime(250);
    expect(onTick).toHaveBeenCalledTimes(2);
    clock.stop();
    clock.stop();
    expect(clock.isRunning()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(onTick).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('start twice leaves exactly one interval and only the new callback ticking', () => {
    const clock = createClock();
    const first = vi.fn();
    const second = vi.fn();
    clock.start(600, first);
    clock.start(300, second);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(900);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(3);
    clock.stop();
  });

  it('restarting at a new speed does not double-fire', () => {
    const clock = createClock();
    const onTick = vi.fn();
    clock.start(600, onTick);
    vi.advanceTimersByTime(600);
    clock.start(120, onTick);
    vi.advanceTimersByTime(120);
    expect(onTick).toHaveBeenCalledTimes(2); // 1 at 600 ms + 1 at 120 ms after restart
    clock.stop();
  });

  it('survives rapid start/stop toggling with no leaked intervals', () => {
    const clock = createClock();
    const onTick = vi.fn();
    for (let i = 0; i < 50; i++) {
      clock.start(100, onTick);
      clock.stop();
    }
    clock.start(100, onTick);
    expect(vi.getTimerCount()).toBe(1);
    clock.stop();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(onTick).not.toHaveBeenCalled();
  });

  it('is not running before the first start', () => {
    expect(createClock().isRunning()).toBe(false);
  });
});

describe('createClock (injected timer)', () => {
  it('clears exactly the handle it created, once per start', () => {
    const calls: string[] = [];
    let next = 0;
    const timer: ClockTimer = {
      setInterval: () => {
        next += 1;
        calls.push(`set:${next}`);
        return next;
      },
      clearInterval: (h) => {
        calls.push(`clear:${String(h)}`);
      },
    };
    const clock = createClock(timer);
    clock.start(10, () => {});
    clock.start(20, () => {});
    clock.stop();
    clock.stop();
    expect(calls).toEqual(['set:1', 'clear:1', 'set:2', 'clear:2']);
  });
});
