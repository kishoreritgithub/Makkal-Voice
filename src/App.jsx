import { useState } from 'react'
import { Theme } from '@astryxdesign/core/theme'
import { LayerProvider } from '@astryxdesign/core/Layer'
import { themes, defaultThemeSlug } from './astryx-themes'
import Dashboard from './views/Dashboard.jsx'
import SignIn from './views/SignIn.jsx'

// There is no citizen-facing app: citizens use an ordinary phone call (simulated here from the
// dashboard). Officials pass a demo sign-in screen (no password, synthetic account), then the dashboard.
const KEY = 'mv_color_mode'
const SESSION = 'mv_signed_in'

const read = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { /* memory only */ } }

export default function App() {
  // light by default (best contrast for a civic tool and a consistent demo); the sidebar toggles dark
  const [mode, setMode] = useState(() => read(KEY) || 'light')
  const [signedIn, setSignedIn] = useState(() => read(SESSION) === '1')
  const change = (m) => { setMode(m); write(KEY, m) }
  const signIn = () => { setSignedIn(true); write(SESSION, '1') }
  const signOut = () => { setSignedIn(false); write(SESSION, null) }
  return (
    <Theme theme={themes[defaultThemeSlug]} mode={mode}>
      <LayerProvider>
        {signedIn
          ? <Dashboard mode={mode} onMode={change} onSignOut={signOut} />
          : <SignIn onSignIn={signIn} />}
      </LayerProvider>
    </Theme>
  )
}
