import { describe, expect, it } from 'vitest';
import { CSS_VAR_NAMES, paletteToCssVars } from './cssVars';
import { THEME_FADE_MS, THEME_FADING_CLASS, applyThemeToRoot, createThemeApplier } from './applyTheme';
import type { MetaLike, RootLike, Timers } from './applyTheme';
import { THEMES } from './themes';

interface FakeRoot extends RootLike {
  readonly classes: Set<string>;
  readonly vars: Map<string, string>;
  readonly log: string[];
}

const fakeRoot = (): FakeRoot => {
  const classes = new Set<string>();
  const vars = new Map<string, string>();
  const log: string[] = [];
  const style = {
    colorScheme: '',
    setProperty(name: string, value: string) {
      vars.set(name, value);
      log.push('vars');
    },
  };
  return {
    classes,
    vars,
    log,
    dataset: {},
    style,
    classList: {
      add: (name) => {
        classes.add(name);
        log.push(`add:${name}`);
      },
      remove: (name) => {
        classes.delete(name);
        log.push(`remove:${name}`);
      },
    },
  };
};

interface FakeTimers extends Timers {
  readonly pending: Map<number, { callback: () => void; ms: number }>;
  readonly cleared: number[];
  runAll(): void;
}

const fakeTimers = (): FakeTimers => {
  let next = 1;
  const pending = new Map<number, { callback: () => void; ms: number }>();
  const cleared: number[] = [];
  return {
    pending,
    cleared,
    set(callback, ms) {
      const id = next++;
      pending.set(id, { callback, ms });
      return id;
    },
    clear(handle) {
      const id = handle as number;
      cleared.push(id);
      pending.delete(id);
    },
    runAll() {
      for (const [id, entry] of [...pending]) {
        pending.delete(id);
        entry.callback();
      }
    },
  };
};

const setup = (reduced = false) => {
  const root = fakeRoot();
  const meta: MetaLike = { content: '' };
  const timers = fakeTimers();
  const applier = createThemeApplier({ root, meta: () => meta, reducedMotion: () => reduced, timers });
  return { root, meta, timers, applier };
};

describe('applyThemeToRoot', () => {
  it('sets data-theme, color-scheme, every palette variable and the theme-color meta', () => {
    for (const theme of Object.values(THEMES)) {
      const root = fakeRoot();
      const meta: MetaLike = { content: '' };
      applyThemeToRoot(theme, root, meta);
      expect(root.dataset['theme']).toBe(theme.id);
      expect(root.style.colorScheme).toBe(theme.mode);
      expect(Object.fromEntries(root.vars)).toEqual(paletteToCssVars(theme.palette));
      expect(root.vars.size).toBe(CSS_VAR_NAMES.length);
      expect(meta.content).toBe(theme.palette.canvas);
    }
  });

  it('works without a meta element', () => {
    expect(() => applyThemeToRoot(THEMES['spooky-dark'], fakeRoot(), null)).not.toThrow();
  });
});

describe('createThemeApplier', () => {
  it('applies immediately and never adds the fading class without fade', () => {
    const { root, applier, timers } = setup();
    applier.apply(THEMES['spooky-dark']);
    expect(root.dataset['theme']).toBe('spooky-dark');
    expect(root.classes.has(THEME_FADING_CLASS)).toBe(false);
    expect(timers.pending.size).toBe(0);
  });

  it('adds the fading class before changing colors, then removes it after the fade time', () => {
    const { root, applier, timers } = setup();
    applier.apply(THEMES['bath-light'], { fade: true });
    expect(root.log.indexOf(`add:${THEME_FADING_CLASS}`)).toBeLessThan(root.log.indexOf('vars'));
    expect(root.classes.has(THEME_FADING_CLASS)).toBe(true);
    expect([...timers.pending.values()].map((t) => t.ms)).toEqual([THEME_FADE_MS]);
    timers.runAll();
    expect(root.classes.has(THEME_FADING_CLASS)).toBe(false);
  });

  it('skips the fade under reduced motion', () => {
    const { root, applier, timers } = setup(true);
    applier.apply(THEMES['bath-light'], { fade: true });
    expect(root.dataset['theme']).toBe('bath-light');
    expect(root.classes.has(THEME_FADING_CLASS)).toBe(false);
    expect(timers.pending.size).toBe(0);
  });

  it('survives 10 rapid toggles: one pending timer, no stuck class, the last theme wins', () => {
    const { root, applier, timers } = setup();
    const ids = ['bath-light', 'spooky-dark'] as const;
    for (let i = 0; i < 10; i += 1) applier.apply(THEMES[ids[i % 2] ?? 'bath-light'], { fade: true });
    expect(timers.pending.size).toBe(1);
    expect(timers.cleared).toHaveLength(9);
    timers.runAll();
    expect(root.classes.has(THEME_FADING_CLASS)).toBe(false);
    // i = 9 is odd, so the last applied theme is ids[1].
    expect(root.dataset['theme']).toBe('spooky-dark');
    expect(root.vars.get('--color-canvas')).toBe(THEMES['spooky-dark'].palette.canvas);
  });

  it('endFade removes the class and cancels the timer', () => {
    const { root, applier, timers } = setup();
    applier.apply(THEMES['bath-light'], { fade: true });
    applier.endFade();
    expect(root.classes.has(THEME_FADING_CLASS)).toBe(false);
    expect(timers.pending.size).toBe(0);
  });

  it('an immediate apply cancels a running fade', () => {
    const { root, applier, timers } = setup();
    applier.apply(THEMES['bath-light'], { fade: true });
    applier.apply(THEMES['spooky-dark']);
    expect(root.classes.has(THEME_FADING_CLASS)).toBe(false);
    expect(timers.pending.size).toBe(0);
    expect(root.dataset['theme']).toBe('spooky-dark');
  });
});
