import { afterEach, describe, expect, it, vi } from 'vitest';
import { bob, breathe, prefersReducedMotion, riseIn, settleIn, stopMotion } from './motion';

const stubWindow = (reduce: boolean): void => {
  vi.stubGlobal('window', { matchMedia: (query: string) => ({ matches: reduce && query.includes('reduce') }) });
};
const fakeElement = (): HTMLElement => ({ style: { opacity: '' } }) as unknown as HTMLElement;

afterEach(() => vi.unstubAllGlobals());

describe('calm motion (requirement 6.5)', () => {
  it('reads the reduce-motion setting, and treats a missing browser as "motion allowed"', () => {
    expect(prefersReducedMotion()).toBe(false); // the node environment has no window
    stubWindow(true);
    expect(prefersReducedMotion()).toBe(true);
    stubWindow(false);
    expect(prefersReducedMotion()).toBe(false);
  });

  it('plays nothing and touches nothing under reduced motion', () => {
    stubWindow(true);
    const element = fakeElement();
    expect(riseIn(element)).toBeNull();
    expect(settleIn(element)).toBeNull();
    expect(bob(element)).toBeNull();
    expect(breathe(element, { width: 300, height: 50 })).toBeNull();
    expect(element.style.opacity).toBe(''); // the bubble is not hidden for an animation that never plays
  });

  it('cancels what it was given, ignoring the empty slots of reduced motion', () => {
    const cancel = vi.fn();
    stopMotion([null, { cancel } as unknown as Parameters<typeof stopMotion>[0][number], null]);
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});
