import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// order matters: reset (layer: reset) -> component styles (layer: astryx-base) -> our layout rules.
// The theme tokens/fonts are imported by ./astryx-themes (via App.jsx).
import '@astryxdesign/core/reset.css'
import '@astryxdesign/core/astryx.css'
import './astryx-themes'
import './app.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
