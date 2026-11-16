import { Object3D } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { createSceneRegistry } from '../sceneRegistry';
import { activeIdleCount, runningIdleCount, startIdle } from './idle';
import { idlePlanFor } from './idlePlan';
import { createThemeSwap } from './themeSwap';

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const setup = () => {
  const registry = createSceneRegistry();
  const roots = [new Object3D(), new Object3D()];
  roots.forEach((root, i) => registry.registerVisualRoot(i, root));
  return { registry, roots, swap: createThemeSwap(registry) };
};

afterEach(() => {
  // leave no suspension behind for other tests
  createThemeSwap(createSceneRegistry()).grow(0);
});

describe('theme swap', () => {
  it('shrinks, calls back, then grows back to exactly 1', async () => {
    const { roots, swap } = setup();
    let done = 0;
    swap.shrink(30, () => (done += 1));
    await wait(120);
    expect(done).toBe(1);
    expect(roots[0].scale.x).toBeCloseTo(0.01, 5);
    swap.grow(30);
    await wait(120);
    expect(roots[0].scale.x).toBeCloseTo(1, 5);
    expect(roots[1].scale.z).toBeCloseTo(1, 5);
  });

  it('a cancelled shrink never calls back, and the next swap still ends at 1', async () => {
    const { roots, swap } = setup();
    let done = 0;
    swap.shrink(60, () => (done += 1));
    await wait(15);
    swap.cancel();
    swap.shrink(20, () => (done += 10));
    await wait(100);
    swap.grow(20);
    await wait(100);
    expect(done).toBe(10);
    expect(roots[0].scale.x).toBeCloseTo(1, 5);
  });

  it('with zero duration is immediate', () => {
    const { roots, swap } = setup();
    let done = false;
    swap.shrink(0, () => (done = true));
    expect(done).toBe(true);
    expect(roots[0].scale.x).toBeCloseTo(0.01, 5);
    swap.grow(0);
    expect(roots[0].scale.x).toBe(1);
  });

  it('pauses idle during the swap and resumes it afterwards without losing a handle', async () => {
    const { roots, swap } = setup();
    const handle = startIdle(roots[0], idlePlanFor('spooky-dark', 'PLAYER', 'mother', 0));
    expect(runningIdleCount()).toBe(1);
    swap.shrink(0);
    expect(runningIdleCount()).toBe(0);
    expect(activeIdleCount()).toBe(1);
    swap.grow(0);
    expect(runningIdleCount()).toBe(1);
    handle.stop();
    expect(activeIdleCount()).toBe(0);
  });
});
