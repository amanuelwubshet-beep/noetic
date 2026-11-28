import { useState } from 'react'
import { Lock, LockOpen } from 'lucide-react'
import { Button } from './Button'
import { checkPin, hasPin, PIN_LENGTH, removePin, setPin } from '../lib/auth'

type Mode = 'idle' | 'edit' | 'remove'

const digitsOnly = (s: string) => s.replace(/\D/g, '').slice(0, PIN_LENGTH)

/** Turn the PIN lock on, change the PIN, or turn it off. */
export function PinSettings() {
  const [enabled, setEnabled] = useState(hasPin())
  const [mode, setMode] = useState<Mode>('idle')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  function close() {
    setMode('idle')
    setCurrent('')
    setNext('')
    setConfirm('')
    setError('')
  }

  async function save() {
    if (enabled && !(await checkPin(current))) {
      setError('The current PIN is wrong.')
      return
    }
    if (next.length !== PIN_LENGTH) {
      setError(`Use ${PIN_LENGTH} digits.`)
      return
    }
    if (next !== confirm) {
      setError("The two PINs don't match.")
      return
    }
    await setPin(next)
    setEnabled(true)
    setMessage(enabled ? 'PIN changed.' : 'PIN lock is on. You will enter it next time you open Noetic.')
    close()
  }

  async function turnOff() {
    if (!(await removePin(current))) {
      setError('The PIN is wrong.')
      return
    }
    setEnabled(false)
    setMessage('PIN lock is off.')
    close()
  }

  const input =
    'h-11 w-full rounded-xl border border-border bg-transparent px-3 text-center text-[18px] tracking-[0.4em] text-ink outline-none focus:border-brand-500 dark:border-border-dark dark:text-ink-dark'

  return (
    <section className="card-surface mt-5 p-5">
      <div className="flex items-center gap-2">
        {enabled ? <Lock className="h-4 w-4 text-brand-600" /> : <LockOpen className="h-4 w-4 text-ink-muted" />}
        <h2 className="text-sm font-semibold text-ink dark:text-ink-dark">PIN lock</h2>
      </div>
      <p className="mt-1 text-[13px] text-ink-muted dark:text-ink-dark-muted">
        {enabled
          ? 'Noetic asks for your PIN each time it opens.'
          : `Protect your study data with a ${PIN_LENGTH}-digit PIN.`}
      </p>

      {mode === 'idle' && (
        <div className="mt-4 flex flex-wrap gap-2">
          {enabled ? (
            <>
              <Button variant="outline" size="sm" onClick={() => { setMessage(''); setMode('edit') }}>Change PIN</Button>
              <Button variant="ghost" size="sm" onClick={() => { setMessage(''); setMode('remove') }}>Turn off</Button>
            </>
          ) : (
            <Button variant="primary" size="sm" onClick={() => { setMessage(''); setMode('edit') }}>Set a PIN</Button>
          )}
        </div>
      )}

      {mode !== 'idle' && (
        <div className="mt-4 flex flex-col gap-3">
          {enabled && (
            <label className="flex flex-col gap-1 text-[12px] text-ink-muted dark:text-ink-dark-muted">
              Current PIN
              <input type="password" inputMode="numeric" autoComplete="off" value={current} onChange={(e) => setCurrent(digitsOnly(e.target.value))} className={input} />
            </label>
          )}
          {mode === 'edit' && (
            <>
              <label className="flex flex-col gap-1 text-[12px] text-ink-muted dark:text-ink-dark-muted">
                New PIN
                <input type="password" inputMode="numeric" autoComplete="off" value={next} onChange={(e) => setNext(digitsOnly(e.target.value))} className={input} />
              </label>
              <label className="flex flex-col gap-1 text-[12px] text-ink-muted dark:text-ink-dark-muted">
                Type it again
                <input type="password" inputMode="numeric" autoComplete="off" value={confirm} onChange={(e) => setConfirm(digitsOnly(e.target.value))} className={input} />
              </label>
            </>
          )}
          <div className="flex gap-2">
            {mode === 'edit' ? (
              <Button variant="primary" size="sm" onClick={save}>Save PIN</Button>
            ) : (
              <Button variant="danger" size="sm" onClick={turnOff}>Turn off PIN lock</Button>
            )}
            <Button variant="ghost" size="sm" onClick={close}>Cancel</Button>
          </div>
        </div>
      )}

      {error && <p className="mt-3 text-[13px] text-danger" role="alert">{error}</p>}
      {message && <p className="mt-3 text-[13px] text-brand-700 dark:text-brand-300">{message}</p>}
    </section>
  )
}
