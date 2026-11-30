import { useState } from 'react'
import { Theme } from '@astryxdesign/core/theme'
import { LayerProvider } from '@astryxdesign/core/Layer'
import { themes, defaultThemeSlug } from './astryx-themes'
import Dashboard from './views/Dashboard.jsx'

// There is no citizen-facing app: citizens use an ordinary phone call (simulated here from the
// dashboard). The only screen is the officials' dashboard, which launches the simulated call.
const KEY = 'mv_color_mode'

export default function App() {
  // light by default (best contrast for a civic tool and a consistent demo); the header toggles dark
  const [mode, setMode] = useState(() => (typeof localStorage !== 'undefined' && localStorage.getItem(KEY)) || 'light')
  const change = (m) => {
    setMode(m)
    try { localStorage.setItem(KEY, m) } catch { /* storage unavailable: keep in memory */ }
  }
  return (
    <Theme theme={themes[defaultThemeSlug]} mode={mode}>
      <LayerProvider>
        <Dashboard mode={mode} onMode={change} />
      </LayerProvider>
    </Theme>
  )
}
