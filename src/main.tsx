import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App'
import { watchBadgeClearance } from './badgeClearance'
import { applyTheme, loadTheme } from './theme'
import { textSize } from './textSize'

applyTheme(loadTheme())
textSize.apply()

registerSW({ immediate: true })
watchBadgeClearance()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
