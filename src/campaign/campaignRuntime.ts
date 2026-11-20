import { useGameStore } from '../store/useGameStore';
import { createCampaignStore } from './campaignStore';
import { createProgressStorage } from './progressStorage';

/**
 * The app's campaign store, wired to the real game store and the browser's storage (`chompchomp.progress`). It
 * records nothing until `useCampaignStore.getState().attach()` is called once at startup (`main.tsx`).
 */
export const useCampaignStore = createCampaignStore({ game: useGameStore, storage: createProgressStorage() });
