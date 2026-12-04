import { useState } from 'react'
import { ExternalLink, KeyRound, Sparkles } from 'lucide-react'
import { Button } from './Button'
import { presetById } from '@shared/presets'
import type { ProviderConfig } from '@shared/types'

/**
 * First-time login / onboarding screen. Shown once, before the app.
 * Its job: help a brand-new user get an AI provider working — in particular,
 * open an OpenRouter account and connect an OpenRouter API key. It does not
 * collect any Noetic account; study data stays on this computer.
 */

const OPENROUTER = presetById('openrouter')
const OPENROUTER_SIGNUP_URL = 'https://openrouter.ai/sign-up' // create an account
const OPENROUTER_KEYS_URL = OPENROUTER?.signupUrl ?? 'https://openrouter.ai/keys' // get an API key

function openExternal(url: string) {
  // Electron routes window.open to the system browser; noopener for safety.
  window.open(url, '_blank', 'noopener')
}

export function FirstRunLogin({ onDone }: { onDone: () => void }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  async function connectOpenRouter() {
    setError(null)
    setNote(null)
    const apiKey = key.trim()
    if (apiKey === '') {
      setError('Paste your OpenRouter API key first, or skip for now.')
      return
    }
    if (!window.amex?.getSettings || !window.amex?.saveSettings) {
      setError('Settings are not available in this build.')
      return
    }
    setBusy(true)
    try {
      const settings = await window.amex.getSettings()
      const provider: ProviderConfig = {
        ...settings.provider,
        kind: OPENROUTER?.transport ?? 'openai',
        presetId: 'openrouter',
        baseUrl: OPENROUTER?.baseUrl ?? 'https://openrouter.ai/api/v1',
        model: OPENROUTER?.model ?? 'google/gemini-2.5-flash',
        apiKey, // sealed by the main process; never stored in plaintext
      }
      await window.amex.saveSettings({ ...settings, provider })
      setNote('OpenRouter connected. You can change this anytime in Settings.')
      // brief confirmation, then enter the app
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your OpenRouter key.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#101014] px-6 text-white"
      style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-bold tracking-tight">Welcome to Noetic</h1>
          <p className="text-sm text-white/70">
            Sign in to get started. Connect an AI provider to generate flashcards, questions, custom simulations, and AI writing.
            Your study data stays on this computer.
          </p>
        </div>

        {/* Recommended: OpenRouter */}
        <section className="space-y-3 rounded-2xl border border-white/15 bg-white/5 p-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#a3d131]" />
            <h2 className="text-base font-semibold">Connect OpenRouter</h2>
            <span className="ml-auto rounded-full bg-[#a3d131]/20 px-2 py-0.5 text-[11px] font-medium text-[#a3d131]">Recommended</span>
          </div>
          <p className="text-sm text-white/70">
            OpenRouter gives you one key for hundreds of AI models, with free options. Create an account, then paste an API key.
          </p>

          {/* 1. open account */}
          <Button
            variant="secondary"
            size="md"
            className="w-full"
            icon={<ExternalLink className="h-4 w-4" />}
            onClick={() => openExternal(OPENROUTER_SIGNUP_URL)}
          >
            Create an OpenRouter account
          </Button>

          {/* 2. get key */}
          <Button
            variant="outline"
            size="md"
            className="w-full"
            icon={<ExternalLink className="h-4 w-4" />}
            onClick={() => openExternal(OPENROUTER_KEYS_URL)}
          >
            Get my OpenRouter API key
          </Button>

          {/* 3. paste key */}
          <label className="block space-y-1">
            <span className="text-xs text-white/70">OpenRouter API key</span>
            <input
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="sk-or-…"
              aria-label="OpenRouter API key"
              className="w-full rounded-xl border border-white/20 bg-black/30 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#a3d131]"
            />
          </label>
          <Button
            variant="primary"
            size="md"
            className="w-full"
            icon={<KeyRound className="h-4 w-4" />}
            disabled={busy}
            onClick={() => void connectOpenRouter()}
          >
            {busy ? 'Connecting…' : 'Save & connect OpenRouter'}
          </Button>
          <p className="text-[11px] text-white/40">Your key is encrypted on this device and only sent to OpenRouter. You can use other providers in Settings instead.</p>
        </section>

        {error && <p className="text-center text-sm text-[#ff9b9b]" role="alert">{error}</p>}
        {note && <p className="text-center text-sm text-[#a3d131]">{note}</p>}

        <div className="text-center">
          <button
            type="button"
            onClick={onDone}
            className="text-sm text-white/50 underline-offset-2 hover:text-white hover:underline"
          >
            Skip for now — set up AI later in Settings
          </button>
        </div>
      </div>
    </div>
  )
}
