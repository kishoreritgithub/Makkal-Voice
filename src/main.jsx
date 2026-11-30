import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// order matters: reset (layer: reset) -> component styles (layer: astryx-base) -> our layout rules.
// The theme tokens/fonts are imported by ./astryx-themes (via App.jsx).
import '@astryxdesign/core/reset.css'
import '@astryxdesign/core/astryx.css'
import './astryx-themes'
// brand type from the team's design: Public Sans (text) and Sora (headings), bundled locally (no CDN)
import '@fontsource/public-sans/400.css'
import '@fontsource/public-sans/600.css'
import '@fontsource/public-sans/700.css'
import '@fontsource/sora/600.css'
import '@fontsource/sora/700.css'
import './app.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
