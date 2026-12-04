import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { resetStreakOnUpdate } from './lib/streak'
import { hasCompletedFirstRun, isAppUnlocked, markFirstRunComplete } from './lib/auth'
import { ErrorScreen } from './components/ErrorScreen'
import { SplashScreen } from './components/SplashScreen'
import { PinLock } from './components/PinLock'
import { FirstRunLogin } from './components/FirstRunLogin'

/** Shows the splash, then first-time login on a fresh install, then the PIN screen when a PIN is set, then the app. */
function Gate() {
  const [splashing, setSplashing] = useState(true)
  const [firstRun, setFirstRun] = useState(!hasCompletedFirstRun())
  const [pinLocked, setPinLocked] = useState(!isAppUnlocked())
  if (splashing) return <SplashScreen onDone={() => setSplashing(false)} />
  // First-time login / onboarding (e.g. connect OpenRouter) on a fresh install.
  if (firstRun)
    return (
      <FirstRunLogin
        onDone={() => {
          markFirstRunComplete()
          setFirstRun(false)
          setPinLocked(!isAppUnlocked())
        }}
      />
    )
  if (pinLocked) return <PinLock onUnlocked={() => setPinLocked(false)} />
  return <App />
}

resetStreakOnUpdate()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorScreen>
      <Gate />
    </ErrorScreen>
  </StrictMode>,
)
