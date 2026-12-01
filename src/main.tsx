import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fredoka/wght.css'
import './index.css'
import App from './App.tsx'
import { initTheme } from './ui/theme/applyTheme'
import { getAudio } from './audio'
import { persistSoundSettings } from './audio/soundStore'
import { startAudioWiring } from './audio/wiring'
import { useSceneThemeStore } from './scene/sceneThemeStore'
import { persistSettings } from './store/settingsStore'
import { tutorialController } from './tutorial/tutorialRuntime'
import { useCampaignStore } from './campaign/campaignRuntime'
import { useDailyStore } from './daily/dailyRuntime'

// Apply the saved (or default dark) theme before React renders, so the first paint has the right colors.
initTheme()

// Saved settings. Play continues the campaign (D96), so the last of the four old levels is no longer restored.
persistSettings()

// The tutorial watches the stores while a lesson runs (it does nothing otherwise).
tutorialController.attach()

// The campaign records each finished campaign match and saves it (bumbergeist.progress).
useCampaignStore.getState().attach()
// The board starts on the next campaign level to beat (level 1 for a new player): what Play continues with (D115).
useCampaignStore.getState().startNext()
// The daily puzzle records each finished daily match, watches the date and saves (bumbergeist.daily).
useDailyStore.getState().attach()

// Sound: silent until the first tap or key press. It follows the scene theme (decision D28).
persistSoundSettings()
startAudioWiring({
  engine: getAudio(),
  sceneTheme: {
    get: () => useSceneThemeStore.getState().sceneThemeId,
    subscribe: (listener) => useSceneThemeStore.subscribe(listener),
  },
})

// iOS Safari pinch-zooms the page through gesture events that CSS touch-action does not cover.
document.addEventListener('gesturestart', (event) => event.preventDefault())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

