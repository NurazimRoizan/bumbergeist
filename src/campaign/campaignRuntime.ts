import { useGameStore } from '../store/useGameStore';
import { createCampaignStore, keepMaxSpeedInSync } from './campaignStore';
import { createProgressStorage } from './progressStorage';

/**
 * The app's campaign store, wired to the real game store and the browser's storage (`bumbergeist.progress`). It
 * records nothing until `useCampaignStore.getState().attach()` is called once at startup (`main.tsx`).
 */
export const useCampaignStore = createCampaignStore({ game: useGameStore, storage: createProgressStorage() });

// Earned speed: the game store's top speed follows the saved progress from the first moment, on every screen.
keepMaxSpeedInSync(useCampaignStore, useGameStore);
