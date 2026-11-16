import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/fredoka/wght.css'
import './index.css'
import App from './App.tsx'
import { initTheme } from './ui/theme/applyTheme'

// Apply the saved (or default dark) theme before React renders, so the first paint has the right colors.
initTheme()

// iOS Safari pinch-zooms the page through gesture events that CSS touch-action does not cover.
document.addEventListener('gesturestart', (event) => event.preventDefault())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

