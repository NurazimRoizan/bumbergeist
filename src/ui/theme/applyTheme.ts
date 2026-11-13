/**
 * Puts the active theme on the page: `data-theme`, `color-scheme`, every palette color as a
 * `--color-*` CSS variable, and `<meta name="theme-color">`. Also owns the short cross-fade
 * class used while switching.
 *
 * The logic lives in `createThemeApplier`, which only needs small structural "like" types, so it
 * is unit tested in Vitest's node environment with fakes (the project has no DOM test library).
 * `initTheme()` is the thin browser wiring.
 */
import { createSafeStorage, getBrowserStorage } from '../../store/keyValueStorage';
import { useThemeStore } from '../../store/themeStore';
import { paletteToCssVars } from './cssVars';
import { resolveInitialTheme } from './resolveTheme';
import { loadTheme, saveTheme } from './themeStorage';
import { THEMES } from './themes';
import type { ThemeDefinition } from './themes';

/** Class on `<html>` while colors cross-fade. The CSS for it arrives in task 4.2. */
export const THEME_FADING_CLASS = 'theme-fading';
/** How long the fading class stays on; a little longer than the 300 ms CSS transition. */
export const THEME_FADE_MS = 320;

export interface RootLike {
  readonly dataset: { [key: string]: string | undefined };
  readonly style: { colorScheme: string; setProperty(name: string, value: string): void };
  readonly classList: { add(name: string): void; remove(name: string): void };
}

export interface MetaLike {
  content: string;
}

/** Writes one theme's attributes, variables and meta color. Does not touch the fading class. */
export const applyThemeToRoot = (theme: ThemeDefinition, root: RootLike, meta: MetaLike | null): void => {
  root.dataset['theme'] = theme.id;
  root.style.colorScheme = theme.mode;
  for (const [name, value] of Object.entries(paletteToCssVars(theme.palette))) {
    root.style.setProperty(name, value);
  }
  if (meta) meta.content = theme.palette.canvas;
};

export interface Timers {
  set(callback: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export interface ApplierDeps {
  readonly root: RootLike;
  /** The `<meta name="theme-color">` element (created on demand in the browser), or null. */
  readonly meta: () => MetaLike | null;
  readonly reducedMotion: () => boolean;
  readonly timers: Timers;
}

export interface ThemeApplier {
  /** Applies a theme. With `fade`, colors cross-fade unless the player prefers reduced motion. */
  apply(theme: ThemeDefinition, options?: { fade?: boolean }): void;
  /** Removes the fading class and cancels its timer (used when the tab is hidden). */
  endFade(): void;
}

export const createThemeApplier = (deps: ApplierDeps): ThemeApplier => {
  let timer: unknown = null;
  let timerActive = false;

  const endFade = (): void => {
    if (timerActive) deps.timers.clear(timer);
    timerActive = false;
    timer = null;
    deps.root.classList.remove(THEME_FADING_CLASS);
  };

  return {
    apply(theme, options) {
      const fade = options?.fade === true && !deps.reducedMotion();
      if (!fade) {
        endFade();
        applyThemeToRoot(theme, deps.root, deps.meta());
        return;
      }
      // Rapid toggles: restart the single timer instead of stacking new ones (requirement 5.5).
      if (timerActive) deps.timers.clear(timer);
      deps.root.classList.add(THEME_FADING_CLASS);
      applyThemeToRoot(theme, deps.root, deps.meta());
      timerActive = true;
      timer = deps.timers.set(() => {
        timerActive = false;
        timer = null;
        deps.root.classList.remove(THEME_FADING_CLASS);
      }, THEME_FADE_MS);
    },
    endFade,
  };
};

const THEME_COLOR_SELECTOR = 'meta[name="theme-color"]';

const domMeta = (): HTMLMetaElement => {
  const existing = document.querySelector<HTMLMetaElement>(THEME_COLOR_SELECTOR);
  if (existing) return existing;
  const created = document.createElement('meta');
  created.name = 'theme-color';
  document.head.appendChild(created);
  return created;
};

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Call once at startup, before React renders (so the first paint already has the right colors).
 * Reads the saved theme (else dark, decision D11), applies it with no fade, then keeps the page
 * and `localStorage` in sync with the theme store. Returns a function that undoes the wiring.
 */
export const initTheme = (): (() => void) => {
  const storage = createSafeStorage(getBrowserStorage());
  const initial = resolveInitialTheme({ saved: loadTheme(storage) });

  // Hydrate without bumping the epoch: starting up is not a theme change.
  useThemeStore.setState({ themeId: initial });

  const applier = createThemeApplier({
    root: document.documentElement,
    meta: domMeta,
    reducedMotion: prefersReducedMotion,
    timers: {
      set: (callback, ms) => window.setTimeout(callback, ms),
      clear: (handle) => window.clearTimeout(handle as number),
    },
  });
  applier.apply(THEMES[initial]);

  const unsubscribe = useThemeStore.subscribe(
    (s) => s.themeId,
    (themeId) => {
      applier.apply(THEMES[themeId], { fade: true });
      saveTheme(storage, themeId);
    },
  );

  // A hidden tab may never run the fade timer's frames; make sure the class cannot stick.
  const onVisibility = (): void => {
    if (document.hidden) applier.endFade();
  };
  document.addEventListener('visibilitychange', onVisibility);

  return () => {
    unsubscribe();
    document.removeEventListener('visibilitychange', onVisibility);
    applier.endFade();
  };
};
