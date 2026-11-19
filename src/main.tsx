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
import { persistSettings, useSettingsStore } from './store/settingsStore'
import { useGameStore } from './store/useGameStore'
import { tutorialController } from './tutorial/tutorialRuntime'
import { restoreLastLevel, trackLastLevel } from './ui/shell/lastLevel'

// Apply the saved (or default dark) theme before React renders, so the first paint has the right colors.
initTheme()

// Saved settings, and Play opens the last of the four levels (decisions D46 and D53).
persistSettings()
restoreLastLevel(useGameStore, useSettingsStore)
trackLastLevel(useGameStore, useSettingsStore)

// The tutorial watches the stores while a lesson runs (it does nothing otherwise).
tutorialController.attach()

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

