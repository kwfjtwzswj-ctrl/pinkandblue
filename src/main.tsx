import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App'
import { watchBadgeClearance } from './badgeClearance'
import { applyTheme, loadTheme } from './theme'

applyTheme(loadTheme())

registerSW({ immediate: true })
watchBadgeClearance()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
