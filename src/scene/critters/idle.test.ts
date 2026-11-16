import { afterEach, describe, expect, it } from 'vitest';
import { activeIdleCount, glowAnimationCount, resumeIdle, runningIdleCount, startIdle, suspendIdle } from './idle';
import type { IdleHandle, IdleRoot } from './idle';
import { idlePlanFor } from './idlePlan';

const makeRoot = (): IdleRoot => ({ position: { x: 0, y: 0 }, rotation: { z: 0 }, scale: { y: 1 } });
const handles: IdleHandle[] = [];
const start = (...args: Parameters<typeof startIdle>): IdleHandle => {
  const handle = startIdle(...args);
  handles.push(handle);
  return handle;
};

afterEach(() => {
  for (const handle of handles.splice(0)) handle.stop();
  resumeIdle('swap');
});

describe('idle lifecycle', () => {
  it('counts a loop while it is alive and returns to zero after stop', () => {
    expect(activeIdleCount()).toBe(0);
    const a = start(makeRoot(), idlePlanFor('spooky-dark', 'PLAYER', 'mother', 0));
    const b = start(makeRoot(), idlePlanFor('bath-light', 'ENEMY', 'little', 1));
    expect(activeIdleCount()).toBe(2);
    expect(runningIdleCount()).toBe(2);
    a.stop();
    a.stop(); // stopping twice is harmless
    expect(activeIdleCount()).toBe(1);
    b.stop();
    expect(activeIdleCount()).toBe(0);
    expect(runningIdleCount()).toBe(0);
  });

  it('puts the root back at rest on stop', () => {
    const root = makeRoot();
    const handle = start(root, idlePlanFor('bath-light', 'PLAYER', 'mother', 3));
    root.position.y = 0.05;
    root.rotation.z = 0.08;
    handle.stop();
    expect(root.position.y).toBe(0);
    expect(root.rotation.z).toBe(0);
    expect(root.scale.y).toBe(1);
  });

  it('pauses while suspended, and resumes when the last reason clears', () => {
    start(makeRoot(), idlePlanFor('spooky-dark', 'PLAYER', 'mother', 0));
    suspendIdle('hidden');
    suspendIdle('swap');
    expect(activeIdleCount()).toBe(1);
    expect(runningIdleCount()).toBe(0);
    resumeIdle('hidden');
    expect(runningIdleCount()).toBe(0);
    resumeIdle('swap');
    expect(runningIdleCount()).toBe(1);
  });

  it('a loop started while suspended waits, then runs on resume', () => {
    suspendIdle('swap');
    start(makeRoot(), idlePlanFor('bath-light', 'ENEMY', 'mother', 2));
    expect(runningIdleCount()).toBe(0);
    resumeIdle('swap');
    expect(runningIdleCount()).toBe(1);
  });

  it('does not reset the scale while a theme swap owns it', () => {
    const root = makeRoot();
    const handle = start(root, idlePlanFor('spooky-dark', 'ENEMY', 'mother', 0));
    suspendIdle('swap');
    root.scale.y = 0.4;
    handle.stop();
    expect(root.scale.y).toBe(0.4);
  });

  it('shares one glow flicker between segments and dims then restores the color', () => {
    const glow = { color: { r: 1, g: 0.8, b: 0.4 } };
    const plan = idlePlanFor('spooky-dark', 'ENEMY', 'little', 0);
    const a = start(makeRoot(), plan, [glow]);
    const b = start(makeRoot(), idlePlanFor('spooky-dark', 'ENEMY', 'little', 1), [glow]);
    expect(glowAnimationCount()).toBe(1);
    a.stop();
    expect(glowAnimationCount()).toBe(1);
    b.stop();
    expect(glowAnimationCount()).toBe(0);
    expect(glow.color).toEqual({ r: 1, g: 0.8, b: 0.4 });
  });
});
