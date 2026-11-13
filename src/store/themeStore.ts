import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type { Palette } from '../ui/theme/palettes';
import { DEFAULT_THEME_ID, THEMES } from '../ui/theme/themes';
import type { ThemeDefinition, ThemeId } from '../ui/theme/themes';

/**
 * Which theme is active. UI-only state: it never touches `useGameStore`, so switching theme
 * cannot reset, pause or change a match (theme-foundation requirement 2.8).
 *
 * Side effects (writing CSS variables, saving the choice) are NOT done here; `initTheme()` in
 * `ui/theme/applyTheme.ts` subscribes to this store once at startup. That keeps the store pure.
 */
export interface ThemeState {
  themeId: ThemeId;
  /** Increases by one on every real change, so non-React code (scene, audio) can subscribe to it. */
  themeEpoch: number;
  setTheme(id: ThemeId): void;
  toggleTheme(): void;
}

const other = (id: ThemeId): ThemeId => (id === 'spooky-dark' ? 'bath-light' : 'spooky-dark');

/** `subscribeWithSelector` is the same middleware the game store uses, for `subscribe(selector, listener)`. */
export const createThemeStore = (initial: ThemeId = DEFAULT_THEME_ID) =>
  create<ThemeState>()(
    subscribeWithSelector((set, get) => ({
      themeId: initial,
      themeEpoch: 0,
      setTheme(id) {
        // Same theme: no change, no new epoch, no notification to subscribers.
        if (id === get().themeId) return;
        set((s) => ({ themeId: id, themeEpoch: s.themeEpoch + 1 }));
      },
      toggleTheme() {
        get().setTheme(other(get().themeId));
      },
    })),
  );

export const useThemeStore = createThemeStore();

/** The active theme, read synchronously. For scene and other non-React code. */
export const getTheme = (): ThemeDefinition => THEMES[useThemeStore.getState().themeId];

/** The active palette, read synchronously. Call at use time, never cache at module load. */
export const getPalette = (): Palette => getTheme().palette;
