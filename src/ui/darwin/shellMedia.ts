import { useSyncExternalStore } from 'react';

/**
 * Media queries the Darwin shell depends on (spec `darwin-game-shell`, design 3). The breakpoints are the same ones
 * `darwin.css` uses, so the layout and the code never disagree about which one is showing.
 */
export const WIDE_QUERY = '(min-width: 1000px)';
/** The window is big enough for the fixed shell; below this the screen falls back to one scrolling column (R1.4). */
export const SHELL_FITS_QUERY = '(min-height: 320px) and (min-width: 320px)';

const watch = (query: string) => ({
  subscribe: (notify: () => void): (() => void) => {
    if (typeof window.matchMedia !== 'function') return () => undefined;
    const list = window.matchMedia(query);
    list.addEventListener('change', notify);
    return () => list.removeEventListener('change', notify);
  },
  read: (): boolean => typeof window.matchMedia !== 'function' || window.matchMedia(query).matches,
});

const wide = watch(WIDE_QUERY);
const fits = watch(SHELL_FITS_QUERY);

/** True from 1,000 px wide. */
export const useIsWide = (): boolean => useSyncExternalStore(wide.subscribe, wide.read, () => true);

/** False when the window is under 320 px tall or wide (in practice: big browser zoom). Switches on resize. */
export const useShellFits = (): boolean => useSyncExternalStore(fits.subscribe, fits.read, () => true);
