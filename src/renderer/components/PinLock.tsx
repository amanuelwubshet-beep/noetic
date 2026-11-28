import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { checkPin, markAppUnlocked, PIN_LENGTH } from '../lib/auth'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back']

/** Asks for the PIN before the app opens. Shown on every launch when a PIN is set. */
export function PinLock({ onUnlocked }: { onUnlocked: () => void }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [attempt, setAttempt] = useState(0)

  async function press(key: string) {
    if (checking) return
    if (key === 'back') {
      setPin((p) => p.slice(0, -1))
      setError('')
      return
    }
    if (!/^\d$/.test(key) || pin.length >= PIN_LENGTH) return
    const next = pin + key
    setPin(next)
    setError('')
    if (next.length === PIN_LENGTH) {
      setChecking(true)
      if (await checkPin(next)) {
        markAppUnlocked()
        onUnlocked()
      } else {
        setError('Wrong PIN. Try again.')
        setAttempt((a) => a + 1)
        setPin('')
        setChecking(false)
      }
    }
  }

  // Digits and Backspace also work from a keyboard.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Backspace') void press('back')
      else if (/^\d$/.test(e.key)) void press(e.key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div
      className="flex h-[100dvh] flex-col items-center justify-center bg-[#101014] px-6 text-white"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <h1 className="text-[22px] font-bold tracking-tight">Enter your PIN</h1>
      <motion.div
        key={attempt}
        animate={attempt ? { x: [0, -10, 10, -6, 6, 0] } : undefined}
        transition={{ duration: 0.35 }}
        className="mt-6 flex gap-4"
        aria-label={`${pin.length} of ${PIN_LENGTH} digits entered`}
      >
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span
            key={i}
            className={`h-3.5 w-3.5 rounded-full border border-white/50 ${i < pin.length ? 'bg-[#a3d131] border-[#a3d131]' : ''}`}
          />
        ))}
      </motion.div>
      <div className="mt-4 min-h-5 text-[13px] text-[#ff9b9b]" role="alert">{error}</div>
      <div className="mt-6 grid w-full max-w-[280px] grid-cols-3 gap-4">
        {KEYS.map((k, i) =>
          k === '' ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              onClick={() => void press(k)}
              disabled={checking}
              aria-label={k === 'back' ? 'Delete' : k}
              className="grid h-16 place-items-center rounded-2xl bg-white/10 text-[22px] font-semibold active:scale-[0.96] active:bg-white/20 disabled:opacity-60"
            >
              {k === 'back' ? '⌫' : k}
            </button>
          ),
        )}
      </div>
    </div>
  )
}
