import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDailyClock, MIDNIGHT_MARGIN_MS, msUntilNextMidnight } from './clock';
import type { DailyVisibilityDoc } from './clock';
import type { LocalDate } from './dates';

/** A fake document that can fire `visibilitychange`. */
const fakeDoc = () => {
  const listeners = new Set<() => void>();
  const doc: DailyVisibilityDoc & { hidden: boolean; fire(): void } = {
    hidden: false,
    addEventListener: (_type, listener) => void listeners.add(listener),
    removeEventListener: (_type, listener) => void listeners.delete(listener),
    fire: () => listeners.forEach((l) => l()),
  };
  return { doc, listeners };
};

describe('msUntilNextMidnight', () => {
  it('counts to the next local midnight', () => {
    expect(msUntilNextMidnight(new Date(2026, 5, 10, 23, 59, 0))).toBe(60_000);
    expect(msUntilNextMidnight(new Date(2026, 5, 10, 0, 0, 0))).toBe(24 * 3600_000);
    expect(msUntilNextMidnight(new Date(2026, 11, 31, 12, 0, 0))).toBe(12 * 3600_000);
  });
});

describe('createDailyClock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the local date from the injected now', () => {
    const clock = createDailyClock({ now: () => new Date(2026, 2, 5, 23, 59, 59), doc: null });
    expect(clock.today()).toEqual({ year: 2026, month: 3, day: 5 });
  });

  it('reports the new date once at midnight and again the next midnight', () => {
    vi.setSystemTime(new Date(2026, 5, 10, 23, 59, 0));
    const seen: LocalDate[] = [];
    const clock = createDailyClock({ doc: null });
    const stop = clock.watch((d) => seen.push(d));
    vi.advanceTimersByTime(59_000);
    expect(seen).toEqual([]);
    vi.advanceTimersByTime(1000 + MIDNIGHT_MARGIN_MS);
    expect(seen).toEqual([{ year: 2026, month: 6, day: 11 }]);
    vi.advanceTimersByTime(24 * 3600_000);
    expect(seen).toEqual([{ year: 2026, month: 6, day: 11 }, { year: 2026, month: 6, day: 12 }]);
    stop();
  });

  it('checks again when the tab becomes visible (a phone that slept through midnight)', () => {
    vi.setSystemTime(new Date(2026, 5, 10, 22, 0, 0));
    const { doc } = fakeDoc();
    const seen: LocalDate[] = [];
    const stop = createDailyClock({ doc }).watch((d) => seen.push(d));
    doc.hidden = true;
    vi.setSystemTime(new Date(2026, 5, 11, 7, 0, 0)); // the timers did not run while asleep
    doc.fire();
    expect(seen).toEqual([]); // still hidden: nothing yet
    doc.hidden = false;
    doc.fire();
    expect(seen).toEqual([{ year: 2026, month: 6, day: 11 }]);
    doc.fire(); // the same day: no second report
    expect(seen).toHaveLength(1);
    // and the midnight timer was set again for the new day
    vi.setSystemTime(new Date(2026, 5, 11, 23, 59, 59));
    vi.advanceTimersByTime(24 * 3600_000);
    expect(seen.at(-1)).toEqual({ year: 2026, month: 6, day: 12 });
    stop();
  });

  it('does not report a clock moved back within the same watch as a new day, and reports it when the date differs', () => {
    vi.setSystemTime(new Date(2026, 5, 10, 12, 0, 0));
    const { doc } = fakeDoc();
    const seen: LocalDate[] = [];
    const stop = createDailyClock({ doc }).watch((d) => seen.push(d));
    vi.setSystemTime(new Date(2026, 5, 10, 8, 0, 0));
    doc.fire();
    expect(seen).toEqual([]);
    vi.setSystemTime(new Date(2026, 5, 9, 8, 0, 0)); // a different date: reported, the streak code ignores it (applyLastSeen)
    doc.fire();
    expect(seen).toEqual([{ year: 2026, month: 6, day: 9 }]);
    stop();
  });

  it('stops: no timer and no listener are left', () => {
    vi.setSystemTime(new Date(2026, 5, 10, 23, 59, 0));
    const { doc, listeners } = fakeDoc();
    const seen: LocalDate[] = [];
    const stop = createDailyClock({ doc }).watch((d) => seen.push(d));
    expect(listeners.size).toBe(1);
    stop();
    expect(listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(48 * 3600_000);
    expect(seen).toEqual([]);
  });
});