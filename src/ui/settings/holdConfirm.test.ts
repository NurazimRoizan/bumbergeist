import { describe, expect, it, vi } from 'vitest';
import { ARM_MS, createHoldConfirm, HOLD_MS } from './holdConfirm';

/** A fake clock: timers run when `advance` passes their time. */
function fakeClock() {
  let now = 0;
  let nextId = 1;
  const pending = new Map<number, { at: number; callback: () => void }>();
  return {
    timers: {
      set(callback: () => void, ms: number) {
        const id = nextId++;
        pending.set(id, { at: now + ms, callback });
        return id;
      },
      clear(handle: unknown) {
        pending.delete(handle as number);
      },
    },
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = [...pending.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        pending.delete(due[0]);
        now = due[1].at;
        due[1].callback();
      }
      now = end;
    },
    get pendingCount() {
      return pending.size;
    },
  };
}

const setup = () => {
  const clock = fakeClock();
  const onConfirm = vi.fn();
  const hold = createHoldConfirm({ onConfirm, timers: clock.timers });
  return { clock, onConfirm, hold };
};

describe('hold to confirm', () => {
  it('uses about one second to hold and three to arm', () => {
    expect(HOLD_MS).toBe(1000);
    expect(ARM_MS).toBe(3000);
  });

  it('confirms after holding for the whole time', () => {
    const { clock, onConfirm, hold } = setup();
    hold.pressStart();
    expect(hold.getState()).toBe('holding');
    clock.advance(HOLD_MS - 1);
    expect(onConfirm).not.toHaveBeenCalled();
    clock.advance(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(hold.getState()).toBe('idle');
  });

  it('a release before the time does nothing but show the hint, then it fades', () => {
    const { clock, onConfirm, hold } = setup();
    hold.pressStart();
    clock.advance(400);
    hold.pressEnd();
    expect(hold.getState()).toBe('hint');
    clock.advance(HOLD_MS * 2);
    expect(onConfirm).not.toHaveBeenCalled();
    clock.advance(ARM_MS);
    expect(hold.getState()).toBe('idle');
    expect(clock.pendingCount).toBe(0);
  });

  it('leaving the button or a cancelled touch goes back to idle with no hint', () => {
    const { clock, onConfirm, hold } = setup();
    hold.pressStart();
    clock.advance(500);
    hold.cancel();
    expect(hold.getState()).toBe('idle');
    clock.advance(5000);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('a new hold after a hint starts from zero', () => {
    const { clock, onConfirm, hold } = setup();
    hold.pressStart();
    clock.advance(900);
    hold.pressEnd();
    hold.pressStart();
    clock.advance(900);
    expect(onConfirm).not.toHaveBeenCalled();
    clock.advance(100);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('the keyboard arms on the first press and confirms on the second', () => {
    const { clock, onConfirm, hold } = setup();
    hold.keyActivate();
    expect(hold.getState()).toBe('armed');
    clock.advance(ARM_MS - 1);
    hold.keyActivate();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(hold.getState()).toBe('idle');
  });

  it('an armed button that is left alone disarms after three seconds', () => {
    const { clock, onConfirm, hold } = setup();
    hold.keyActivate();
    clock.advance(ARM_MS);
    expect(hold.getState()).toBe('idle');
    hold.keyActivate(); // arms again, does not confirm
    expect(onConfirm).not.toHaveBeenCalled();
    expect(hold.getState()).toBe('armed');
  });

  it('a key press while holding is ignored', () => {
    const { onConfirm, hold } = setup();
    hold.pressStart();
    hold.keyActivate();
    expect(hold.getState()).toBe('holding');
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('tells subscribers about changes only, and stops after unsubscribe', () => {
    const { hold } = setup();
    const listener = vi.fn();
    const stop = hold.subscribe(listener);
    hold.cancel(); // idle already
    expect(listener).not.toHaveBeenCalled();
    hold.pressStart();
    hold.pressEnd();
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    hold.keyActivate();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('dispose clears the timer', () => {
    const { clock, onConfirm, hold } = setup();
    hold.pressStart();
    hold.dispose();
    clock.advance(HOLD_MS * 2);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(clock.pendingCount).toBe(0);
  });
});
