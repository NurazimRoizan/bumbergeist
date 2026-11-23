import { getAudio } from '../audio';
import { useEditorStore } from '../store/editorStore';
import { useScreenStore } from '../store/screenStore';
import { useCampaignStore } from '../campaign/campaignRuntime';
import { useGameStore } from '../store/useGameStore';
import { PHONE_MEDIA_QUERY } from '../ui/phone/phoneLayout';
import { createTutorialController } from './tutorialController';
import { createTutorialStorage } from './tutorialStorage';
import { useTutorialStore } from './tutorialStore';

/**
 * The app's tutorial controller, wired to the real stores, the audio engine and the browser's timers. Nothing runs
 * until `tutorialController.attach()` is called once at startup (task 5.1); `start`, `skip`, `next` and `reset` are
 * what the home screen, the overlay and Reset saved data use.
 */
export const tutorialController = createTutorialController({
  tutorial: useTutorialStore,
  game: useGameStore,
  editor: useEditorStore,
  screen: useScreenStore,
  campaign: { startNext: () => useCampaignStore.getState().startNext() },
  storage: createTutorialStorage(),
  isPhone: () => window.matchMedia(PHONE_MEDIA_QUERY).matches,
  playSound: (cue) => getAudio().play(cue),
  timers: { set: (callback, ms) => window.setInterval(callback, ms), clear: (handle) => window.clearInterval(handle as number) },
  now: () => performance.now(),
});