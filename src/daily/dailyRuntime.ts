import { useGameStore } from '../store/useGameStore';
import { createDailyClock } from './clock';
import { createDailyStore } from './dailyStore';
import { createDailyStorage } from './dailyStorage';
import { parsePoolJson } from './generator/load';
import poolText from './pool.json?raw';

/**
 * The app's daily puzzle store, wired to the real game store, the browser's storage (`bumbergeist.daily`), the device
 * clock and the committed pool. It records nothing and watches no date until `useDailyStore.getState().attach()` is
 * called once at startup (`main.tsx`).
 */
export const useDailyStore = createDailyStore({
  game: useGameStore,
  storage: createDailyStorage(),
  clock: createDailyClock(),
  pool: parsePoolJson(poolText),
});