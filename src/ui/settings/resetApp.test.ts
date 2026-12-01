import { describe, expect, it } from 'vitest';
import { resetApp } from './resetApp';
import type { ResetDeps } from './resetApp';

function setup(storageKeys: string[]) {
  const calls: string[] = [];
  const data = new Set(storageKeys);
  const deps: ResetDeps = {
    tutorial: { reset: () => void calls.push('tutorial') },
    campaign: {
      reset: () => void calls.push('campaign'),
      startNext: () => {
        calls.push('level 1');
        return true;
      },
    },
    daily: { reset: () => void calls.push('daily') },
    darwin: { reset: () => void calls.push('darwin') },
    settings: { resetSettings: () => void calls.push('settings') },
    theme: { setTheme: (id) => void calls.push(`theme ${id}`) },
    sound: {
      setMuted: (m) => void calls.push(`muted ${m}`),
      setVolume: (v) => void calls.push(`volume ${v}`),
      setAmbience: (a) => void calls.push(`music ${a}`),
    },
    screen: { goHome: () => void calls.push('home') },
    storage: {
      get length() {
        return data.size;
      },
      key: (i) => [...data][i] ?? null,
      removeItem: (k) => {
        calls.push(`remove ${k}`);
        data.delete(k);
      },
    },
  };
  return { calls, data, deps };
}

describe('resetApp', () => {
  it('puts the stores back to the first-launch values and goes home', () => {
    const { calls, deps } = setup([]);
    resetApp(deps);
    expect(calls).toEqual(['tutorial', 'daily', 'darwin', 'campaign', 'level 1', 'settings', 'theme spooky-dark', 'muted false', 'volume 0.5', 'music true', 'home']);
  });

  it('clears the saved keys last, so nothing is written back after the clear', () => {
    const { calls, deps } = setup(['bumbergeist.theme', 'bumbergeist.sound']);
    resetApp(deps);
    const firstRemove = calls.findIndex((c) => c.startsWith('remove '));
    expect(firstRemove).toBeGreaterThan(calls.indexOf('home'));
    expect(calls.slice(firstRemove).every((c) => c.startsWith('remove '))).toBe(true);
  });

  it('removes only bumbergeist. keys and reports how many', () => {
    const { data, deps } = setup(['bumbergeist.theme', 'bumbergeist.settings', 'other.key']);
    expect(resetApp(deps)).toBe(2);
    expect([...data]).toEqual(['other.key']);
  });

  it('does not throw without storage', () => {
    const { deps } = setup([]);
    expect(() => resetApp({ ...deps, storage: null })).not.toThrow();
    expect(resetApp({ ...deps, storage: null })).toBe(0);
  });
});
