import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { resetStreakOnUpdate } from './lib/streak'
import { isAppUnlocked } from './lib/auth'
import { ErrorScreen } from './components/ErrorScreen'
import { SplashScreen } from './components/SplashScreen'
import { PinLock } from './components/PinLock'

/** Shows the splash, then the PIN screen when a PIN is set, then the app. */
function Gate() {
  const [splashing, setSplashing] = useState(true)
  const [pinLocked, setPinLocked] = useState(!isAppUnlocked())
  if (splashing) return <SplashScreen onDone={() => setSplashing(false)} />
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
