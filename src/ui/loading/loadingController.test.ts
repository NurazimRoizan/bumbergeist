import { describe, expect, it, vi } from 'vitest';
import { createLoadingController } from './loadingController';

function fakeClock() {
  let time = 0;
  let nextId = 1;
  const pending = new Map<number, { at: number; callback: () => void }>();
  return {
    now: () => time,
    timers: {
      set(callback: () => void, ms: number) {
        const id = nextId++;
        pending.set(id, { at: time + ms, callback });
        return id;
      },
      clear(handle: unknown) {
        pending.delete(handle as number);
      },
    },
    advanceTo(target: number) {
      for (;;) {
        const due = [...pending.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        pending.delete(due[0]);
        time = due[1].at;
        due[1].callback();
      }
      time = target;
    },
    get pending() {
      return pending.size;
    },
  };
}

describe('createLoadingController', () => {
  it('a fast load never shows anything (default 300 ms delay)', () => {
    const clock = fakeClock();
    const controller = createLoadingController(clock);
    const listener = vi.fn();
    controller.subscribe(listener);
    controller.start();
    clock.advanceTo(100);
    controller.finish();
    clock.advanceTo(5000);
    expect(listener).not.toHaveBeenCalled();
    expect(controller.getView().visible).toBe(false);
  });

  it('shows after the delay by its own timer, and tells subscribers once', () => {
    const clock = fakeClock();
    const controller = createLoadingController(clock);
    const listener = vi.fn();
    controller.subscribe(listener);
    controller.start();
    clock.advanceTo(299);
    expect(controller.getView().visible).toBe(false);
    clock.advanceTo(300);
    expect(controller.getView()).toMatchObject({ phase: 'shown', visible: true });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('with no delay it shows at once and hides 600 ms after the start when the work ends sooner', () => {
    const clock = fakeClock();
    const controller = createLoadingController({ ...clock, showDelayMs: 0 });
    controller.start();
    expect(controller.getView().visible).toBe(true);
    clock.advanceTo(200);
    controller.finish();
    expect(controller.getView().visible).toBe(true);
    clock.advanceTo(599);
    expect(controller.getView().visible).toBe(true);
    clock.advanceTo(600);
    expect(controller.getView()).toMatchObject({ phase: 'ready', visible: false });
    expect(clock.pending).toBe(0);
  });

  it('fail() shows the failure at once and it stays', () => {
    const clock = fakeClock();
    const controller = createLoadingController({ ...clock, showDelayMs: 0 });
    controller.start();
    clock.advanceTo(50);
    controller.fail();
    expect(controller.getView()).toMatchObject({ phase: 'failed', visible: true });
    clock.advanceTo(60_000);
    expect(controller.getView().phase).toBe('failed');
  });

  it('gives up by itself after 20 s', () => {
    const clock = fakeClock();
    const controller = createLoadingController({ ...clock, showDelayMs: 0 });
    controller.start();
    clock.advanceTo(19_999);
    expect(controller.getView().phase).toBe('shown');
    clock.advanceTo(20_000);
    expect(controller.getView().phase).toBe('failed');
    expect(clock.pending).toBe(0);
  });

  it('returns the same view object until something changes', () => {
    const clock = fakeClock();
    const controller = createLoadingController({ ...clock, showDelayMs: 0 });
    controller.start();
    const first = controller.getView();
    clock.advanceTo(100);
    expect(controller.getView()).toBe(first);
  });

  it('stops notifying after unsubscribe', () => {
    const clock = fakeClock();
    const controller = createLoadingController(clock);
    const listener = vi.fn();
    controller.subscribe(listener)();
    controller.start();
    clock.advanceTo(400);
    expect(listener).not.toHaveBeenCalled();
  });
});
