import { useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Gauge,
  Plus,
  Eye,
  EyeOff,
  KeyRound,
  Monitor,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  Zap,
} from 'lucide-react'

import { Button } from '../components/Button'
import { Banner } from '../components/Banner'
import { cn } from '../lib/cn'
import { PRESETS, presetById, type ProviderPreset } from '@shared/presets'
import type { ActivityStat, AppSettings, ProviderConfig, ProviderSpeed } from '@shared/types'
import { PhoneSync } from '../components/PhoneSync'
import { DeveloperCredit } from '../components/DeveloperCredit'

/** A blank fallback row, defaulting to a free fast provider. */
import { PinSettings } from '../components/PinSettings'
import { Select } from '../components/Select'
import type { VoicePack } from '@shared/types'
import { resetApp } from '../lib/auth'

function blankFallback(d: AppSettings): ProviderConfig {
  return {
    kind: 'openai',
    presetId: 'groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: '',
    apiKey: '',
    temperature: d.provider.temperature,
  }
}

const PRICING_BADGE: Record<'free' | 'freemium' | 'paid', { label: string; className: string }> = {
  free: { label: 'Free', className: 'bg-success/15 text-success-dark dark:text-success' },
  freemium: { label: 'Free tier', className: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300' },
  paid: { label: 'Paid', className: 'bg-surface text-ink-muted dark:bg-surface-dark-raised dark:text-ink-dark-muted' },
}

export function SettingsPage({
  settings,
  onSaved,
}: {
  settings: AppSettings
  onSaved: (s: AppSettings) => void
}) {
  const [draft, setDraft] = useState<AppSettings>(settings)
  const [models, setModels] = useState<string[]>([])
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [hasStoredKey, setHasStoredKey] = useState(false)
  const [benchmarking, setBenchmarking] = useState(false)
  const [benchResults, setBenchResults] = useState<ProviderSpeed[]>([])

  /** Providers that are complete enough to actually be benchmarked. */
  const chainLength = [draft.provider, ...(draft.fallbacks ?? [])].filter(
    (p) => p?.model && p?.baseUrl,
  ).length

  /** Append a blank fallback row, pre-filled with a free fast provider. */
  function addFallback() {
    setDraft((d) => ({
      ...d,
      fallbacks: [...(d.fallbacks ?? []), blankFallback(d)],
    }))
  }

  function updateFallback(index: number, next: ProviderConfig) {
    setDraft((d) => {
      const list = [...(d.fallbacks ?? [])]
      list[index] = next
      return { ...d, fallbacks: list }
    })
  }

  function removeFallback(index: number) {
    setDraft((d) => ({
      ...d,
      fallbacks: (d.fallbacks ?? []).filter((_, j) => j !== index),
    }))
  }

  async function runBenchmark() {
    setBenchmarking(true)
    setBenchResults([])
    try {
      setBenchResults(await window.amex.benchmarkProviders())
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Benchmark failed.',
      })
    } finally {
      setBenchmarking(false)
    }
  }

  const isOllama = draft.provider.kind === 'ollama'
  /** Ollama and LM Studio both serve models from this machine. */
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(draft.provider.baseUrl)
  const activePreset = presetById(draft.provider.presetId)
  const needsKey = activePreset?.needsKey ?? draft.provider.kind !== 'ollama'

  /* Load discoverable models for providers that can enumerate them. */
  useEffect(() => {
    if (draft.provider.kind === 'ollama') {
      let cancelled = false
      void window.amex.listOllamaModels(draft.provider.baseUrl).then((m) => {
        if (!cancelled) setModels(m)
      })
      return () => {
        cancelled = true
      }
    }

    if (draft.provider.kind === 'gemini') {
      let cancelled = false
      void window.amex.listGeminiModels().then((m) => {
        if (!cancelled) setModels(m)
      })
      return () => {
        cancelled = true
      }
    }

    setModels([])
    return undefined
  }, [draft.provider.kind, draft.provider.baseUrl, hasStoredKey])

  useEffect(() => {
    void window.amex.revealKey().then((k) => setHasStoredKey(Boolean(k)))
  }, [])

  function patchProvider(patch: Partial<AppSettings['provider']>) {
    setDraft((d) => ({ ...d, provider: { ...d.provider, ...patch } }))
    setTestResult(null)
    setSaved(false)
  }

  function selectPreset(preset: ProviderPreset) {
    setDraft((d) => ({
      ...d,
      provider: {
        ...d.provider,
        kind: preset.transport,
        presetId: preset.id,
        baseUrl: preset.baseUrl,
        model: preset.model,
        // Keys are provider-specific; never carry one across services.
        apiKey: '',
      },
    }))
    setTestResult(null)
    setSaved(false)
  }

  async function runTest() {
    setTesting(true)
    setTestResult(null)
    // Persist first so the main process can read the key we just typed.
    if (draft.provider.apiKey) {
      await window.amex.saveSettings(draft)
    }
    const result = await window.amex.testProvider(draft.provider)
    setTestResult(result)
    setTesting(false)
  }

  async function save() {
    setSaving(true)
    const savedSettings = await window.amex.saveSettings(draft)
    onSaved(savedSettings)
    setDraft(savedSettings)
    setSaved(true)
    setSaving(false)
    setTimeout(() => setSaved(false), 2500)
  }

  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">Settings</h1>
        <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
          Choose which AI model writes your cards.
        </p>
        <div className="mt-2">
          <DeveloperCredit />
        </div>
      </header>

      <div className="mb-6">
        <PhoneSync />
      </div>

      {/* Provider */}
      <section className="card-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink dark:text-ink-dark">
            AI provider
          </h2>
          <span className="text-[11px] text-ink-faint dark:text-ink-dark-faint">
            Works with any hosted AI service
          </span>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PRESETS.map((p) => {
            const active = draft.provider.presetId === p.id
            const badge = PRICING_BADGE[p.pricing]
            return (
              <button
                key={p.id}
                onClick={() => selectPreset(p)}
                className={cn(
                  'rounded-xl border-2 p-3.5 text-left transition-all',
                  active
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10'
                    : 'border-border hover:border-brand-300 dark:border-border-dark dark:hover:border-brand-500/40',
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 transition-colors',
                      active ? 'border-brand-500' : 'border-border dark:border-border-dark',
                    )}
                  >
                    {active && <span className="h-2 w-2 rounded-full bg-brand-500" />}
                  </span>
                  <span className="truncate text-[13px] font-medium text-ink dark:text-ink-dark">
                    {p.label}
                  </span>
                  <span
                    className={cn(
                      'ml-auto shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide',
                      badge.className,
                    )}
                  >
                    {badge.label}
                  </span>
                </div>
                <p className="mt-1 pl-6 text-[11px] leading-snug text-ink-muted dark:text-ink-dark-muted">
                  {p.note}
                </p>
              </button>
            )
          })}
        </div>

        {/* Endpoint */}
        <div className="mt-4">
          <label htmlFor="base" className="text-[13px] font-medium text-ink dark:text-ink-dark">
            {isLocal ? 'Server address' : 'API base URL'}
          </label>
          <input
            id="base"
            type="text"
            value={draft.provider.baseUrl}
            onChange={(e) => patchProvider({ baseUrl: e.target.value, presetId: 'custom' })}
            className="mt-1 h-10 w-full rounded-xl border border-border bg-surface-raised px-3 font-mono text-[13px] outline-none focus:border-brand-400 dark:border-border-dark dark:bg-surface-dark-raised"
          />
          <p className="mt-1 text-[11px] text-ink-faint dark:text-ink-dark-faint">
            Any OpenAI-compatible endpoint works. Endpoints pasted without{' '}
            <code className="rounded bg-black/5 px-1 dark:bg-white/10">/v1</code> get it added
            automatically.
          </p>
          {isOllama && (
            <button
              onClick={() => void window.amex.listOllamaModels(draft.provider.baseUrl).then(setModels)}
              className="mt-1 inline-flex items-center gap-1 text-[11px] text-brand-600 hover:underline dark:text-brand-300"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh model list
            </button>
          )}
        </div>

        {/* Model */}
        <div className="mt-4">
          <label htmlFor="model" className="text-[13px] font-medium text-ink dark:text-ink-dark">
            Model
          </label>

          {models.length > 0 ? (
            <Select
              value={draft.provider.model}
              onChange={(v) => patchProvider({ model: v })}
              placeholder="Select a model…"
              ariaLabel="Model"
              options={models.map((m) => ({ value: m, label: m }))}
              className="mt-1"
            />
          ) : (
            <input
              id="model"
              type="text"
              value={draft.provider.model}
              onChange={(e) => patchProvider({ model: e.target.value })}
              placeholder={activePreset?.model || 'e.g. gpt-4o-mini'}
              className="mt-1 h-10 w-full rounded-xl border border-border bg-surface-raised px-3 font-mono text-[13px] outline-none placeholder:text-ink-faint focus:border-brand-400 dark:border-border-dark dark:bg-surface-dark-raised"
            />
          )}

          {isOllama && models.length === 0 && (
            <Banner tone="warning" className="mt-2" title="No Ollama models found">
              Start Ollama and pull a model, e.g.{' '}
              <code className="rounded bg-black/5 px-1 dark:bg-white/10">ollama pull gemma3:4b</code>
              — or pick a hosted provider above.
            </Banner>
          )}

          {draft.provider.kind === 'gemini' && models.length > 0 && (
            <p className="mt-1 text-[11px] text-ink-faint dark:text-ink-dark-faint">
              {models.length} models available to your key. Google retires older ids, so
              picking from this list avoids surprises.
            </p>
          )}
        </div>

        {/* API key */}
        {needsKey && (
          <div className="mt-4">
            <label htmlFor="key" className="text-[13px] font-medium text-ink dark:text-ink-dark">
              API key
            </label>
            <div className="relative mt-1">
              <input
                id="key"
                type={showKey ? 'text' : 'password'}
                value={draft.provider.apiKey}
                onChange={(e) => patchProvider({ apiKey: e.target.value })}
                placeholder={hasStoredKey ? '•••••••• (saved)' : 'Paste your key'}
                autoComplete="off"
                className="h-10 w-full rounded-xl border border-border bg-surface-raised px-3 pr-10 font-mono text-[13px] outline-none placeholder:text-ink-faint focus:border-brand-400 dark:border-border-dark dark:bg-surface-dark-raised"
              />
              <button
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-ink-faint transition-colors hover:text-ink dark:hover:text-ink-dark"
                aria-label={showKey ? 'Hide key' : 'Show key'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-faint dark:text-ink-dark-faint">
              <span className="inline-flex items-center gap-1">
                <KeyRound className="h-3 w-3" />
                Encrypted with your operating system keychain before being written to disk.
              </span>
              {activePreset && (
                <button
                  onClick={() => window.open(activePreset.signupUrl, '_blank', 'noopener')}
                  className="inline-flex items-center gap-1 text-brand-600 hover:underline dark:text-brand-300"
                >
                  Get a {activePreset.label} key
                  <ExternalLink className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Temperature */}
        <div className="mt-4">
          <label htmlFor="temp" className="text-[13px] font-medium text-ink dark:text-ink-dark">
            Creativity
          </label>
          <div className="mt-1 flex items-center gap-2">
            <input
              id="temp"
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={draft.provider.temperature}
              onChange={(e) => patchProvider({ temperature: Number(e.target.value) })}
              className="w-40 accent-brand-500"
            />
            <span className="text-sm tabular-nums text-ink-muted dark:text-ink-dark-muted">
              {draft.provider.temperature.toFixed(1)}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-ink-faint dark:text-ink-dark-faint">
            Lower is more factual and predictable. Higher produces more varied phrasing.
          </p>
        </div>

        {/* Test */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={runTest}
            loading={testing}
            disabled={!draft.provider.model}
            icon={<Zap className="h-4 w-4" />}
          >
            Test connection
          </Button>

          {testResult && (
            <span
              className={cn(
                'inline-flex items-center gap-1 text-[13px]',
                testResult.ok
                  ? 'text-success'
                  : 'text-danger',
              )}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4" />
              ) : (
                <AlertCircle className="h-4 w-4" />
              )}
              {testResult.message}
            </span>
          )}
        </div>
      </section>

      {/* Fallback providers */}
      <section className="card-surface mt-4 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-ink-dark">
            <ShieldCheck className="h-4 w-4 text-brand-500" />
            Fallback providers
          </h2>
          <span className="text-[11px] text-ink-faint dark:text-ink-dark-faint">
            Used automatically when the one above is busy or out of quota
          </span>
        </div>

        <p className="mt-2 text-xs text-ink-muted dark:text-ink-dark-muted">
          Generation tries these in order and moves on the moment one fails, so a
          rate-limited or exhausted key never stops a run. Add a second free key
          and you effectively cannot be blocked.
        </p>

        <div className="mt-4 space-y-2">
          {(draft.fallbacks ?? []).length === 0 && (
            <p className="rounded-xl border border-dashed border-border px-4 py-3 text-center text-xs text-ink-faint dark:border-border-dark dark:text-ink-dark-faint">
              No fallbacks yet.
            </p>
          )}

          {(draft.fallbacks ?? []).map((fb, i) => (
            <FallbackRow
              key={fb.presetId}
              index={i}
              value={fb}
              onChange={(next) => updateFallback(i, next)}
              onRemove={() => removeFallback(i)}
            />
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={addFallback}
            icon={<Plus className="h-3.5 w-3.5" />}
          >
            Add provider
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={runBenchmark}
            loading={benchmarking}
            disabled={chainLength === 0}
            icon={<Gauge className="h-3.5 w-3.5" />}
          >
            Benchmark speed
          </Button>
        </div>

        {benchResults.length > 0 && (
          <div className="mt-4 space-y-1">
            {benchResults.map((r, i) => (
              <div
                key={r.presetId + i}
                className={cn(
                  'flex items-center gap-2 rounded-xl px-3 py-2 text-[13px]',
                  r.ok
                    ? 'bg-surface dark:bg-surface-dark-raised'
                    : 'bg-danger/10',
                )}
              >
                {r.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-danger" />
                )}
                <span className="min-w-0 flex-1 truncate font-medium text-ink dark:text-ink-dark">
                  {r.label}
                </span>
                {r.ok ? (
                  <>
                    <span className="shrink-0 text-xs text-ink-muted dark:text-ink-dark-muted">
                      ~{r.cardsPerMinute} cards/min
                    </span>
                    <span className="w-16 shrink-0 text-right text-xs tabular-nums text-ink-faint dark:text-ink-dark-faint">
                      {r.ms} ms
                    </span>
                    {i === 0 && (
                      <span className="shrink-0 rounded-md bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                        Fastest
                      </span>
                    )}
                  </>
                ) : (
                  <span className="shrink-0 text-xs text-danger">{r.message}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Generation defaults */}
      <section className="card-surface mt-4 p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink dark:text-ink-dark">
          <Cpu className="h-4 w-4 text-brand-500" />
          Generation
        </h2>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cpc" className="text-[13px] font-medium text-ink dark:text-ink-dark">
              Cards per section
            </label>
            <input
              id="cpc"
              type="number"
              min={3}
              max={20}
              value={draft.cardsPerChunk}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  cardsPerChunk: Math.max(3, Math.min(20, Number(e.target.value) || 8)),
                }))
              }
              className="mt-1 h-10 w-full rounded-xl border border-border bg-surface-raised px-3 text-sm outline-none focus:border-brand-400 dark:border-border-dark dark:bg-surface-dark-raised"
            />
          </div>

          <div>
            <label htmlFor="chunk" className="text-[13px] font-medium text-ink dark:text-ink-dark">
              Section size (characters)
            </label>
            <input
              id="chunk"
              type="number"
              min={2000}
              max={12000}
              step={500}
              value={draft.chunkSize}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  chunkSize: Math.max(2000, Math.min(12000, Number(e.target.value) || 6000)),
                }))
              }
              className="mt-1 h-10 w-full rounded-xl border border-border bg-surface-raised px-3 text-sm outline-none focus:border-brand-400 dark:border-border-dark dark:bg-surface-dark-raised"
            />
            <p className="mt-1 text-[11px] text-ink-faint dark:text-ink-dark-faint">
              Smaller chunks use less memory; larger ones keep more context.
            </p>
          </div>
        </div>
      </section>

      <PinSettings />

      {/* Appearance */}
      <section className="card-surface mt-4 p-5">
        <h2 className="text-sm font-semibold text-ink dark:text-ink-dark">Appearance</h2>
        <div className="mt-4 flex gap-2">
          {(
            [
              ['light', 'Light', <Sun key="s" className="h-4 w-4" />],
              ['dark', 'Dark', <Moon key="m" className="h-4 w-4" />],
              ['system', 'System', <Monitor key="y" className="h-4 w-4" />],
            ] as const
          ).map(([value, label, icon]) => {
            const active = draft.theme === value
            return (
              <button
                key={value}
                onClick={() => {
                  setDraft((d) => ({ ...d, theme: value }))
                  setSaved(false)
                }}
                className={cn(
                  'flex flex-1 items-center justify-center gap-2 rounded-xl border-2 py-2.5 text-[13px] font-medium transition-all',
                  active
                    ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300'
                    : 'border-border text-ink-muted hover:border-brand-300 dark:border-border-dark dark:hover:border-brand-500/40',
                )}
              >
                {icon}
                {label}
              </button>
            )
          })}
        </div>
        <h3 className="mt-6 text-sm font-semibold text-ink dark:text-ink-dark">Style</h3>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {(
            [
              ['clay', 'Claymorphism', 'Soft, puffy cards'],
              ['glass', 'Glassmorphism', 'Frosted translucent panels'],
              ['neumorphic', 'Neumorphism', 'Soft extruded shapes'],
              ['minimal', 'Minimalism', 'Flat, plain, no shadows'],
              ['brutal', 'Brutalism', 'Thick borders, hard shadows'],
            ] as const
          ).map(([value, label, hint]) => {
            const active = (draft.style ?? 'clay') === value
            return (
              <button
                key={value}
                onClick={() => {
                  setDraft((d) => ({ ...d, style: value }))
                  setSaved(false)
                }}
                className={cn(
                  'rounded-xl border-2 px-3 py-2.5 text-left transition-all',
                  active
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10'
                    : 'border-border hover:border-brand-300 dark:border-border-dark dark:hover:border-brand-500/40',
                )}
              >
                <div className="text-[13px] font-medium text-ink dark:text-ink-dark">{label}</div>
                <div className="mt-1 text-[11px] text-ink-muted dark:text-ink-dark-muted">{hint}</div>
              </button>
            )
          })}
        <h3 className="mt-6 text-sm font-semibold text-ink dark:text-ink-dark">Study activity stat</h3>
        <p className="mt-1 text-xs text-ink-muted dark:text-ink-dark-muted">
          How the study-activity stat on the Progress page is drawn.
        </p>
        <Select
          className="mt-3 max-w-sm"
          ariaLabel="Study activity stat"
          value={draft.activityStat ?? 'semicircle'}
          onChange={(value) => {
            const next = { ...draft, activityStat: value as ActivityStat }
            setDraft(next)
            setSaved(false)
            void window.amex.saveSettings(next).then(onSaved).then(() => setSaved(true))
          }}
          options={[
            { value: 'semicircle', label: 'Semi-circle', hint: 'Half-circle gauge' },
            { value: 'graph', label: 'Graph', hint: 'Daily bar chart' },
          ]}
        />

        <h3 className="mt-6 text-sm font-semibold text-ink dark:text-ink-dark">Read-aloud voice</h3>
        <Select
          className="mt-3 max-w-sm"
          ariaLabel="Read-aloud voice"
          value={draft.voicePack ?? 'us-female'}
          onChange={(value) => {
            // Choosing a voice applies at once: it is saved and a sample is read aloud.
            const next = { ...draft, voicePack: value as VoicePack }
            setDraft(next)
            void window.amex.saveSettings(next).then(() => setSaved(true))
            void window.amex.speak('This is the read-aloud voice you chose.', value as VoicePack)
          }}
          options={[
            { value: 'us-female', label: 'US female', hint: 'Clear, default' },
            { value: 'us-male', label: 'US male', hint: 'Deeper voice' },
            { value: 'uk-female', label: 'UK female', hint: 'British accent' },
            { value: 'uk-male', label: 'UK male', hint: 'British, deeper' },
            { value: 'calm', label: 'Calm', hint: 'Slower, for study' },
            { value: 'fast', label: 'Quick', hint: 'Faster delivery' },
          ]}
        />

        <h3 className="mt-6 text-sm font-semibold text-ink dark:text-ink-dark">Background</h3>
        <div className="mt-3 flex items-center gap-3">
          <input
            type="color"
            aria-label="Background colour"
            value={draft.backgroundColor || '#ffffff'}
            onChange={(e) => {
              setDraft((d) => ({ ...d, backgroundColor: e.target.value }))
              setSaved(false)
            }}
            className="h-10 w-16 cursor-pointer rounded-lg border border-border bg-transparent p-1 dark:border-border-dark"
          />
          <span className="text-xs text-ink-muted dark:text-ink-dark-muted">{draft.backgroundColor || 'Style default'}</span>
          {draft.backgroundColor && (
            <button
              onClick={() => {
                setDraft((d) => ({ ...d, backgroundColor: undefined }))
                setSaved(false)
              }}
              className="rounded-lg border border-border px-3 py-1.5 text-xs text-ink dark:border-border-dark dark:text-ink-dark"
            >
              Use style default
            </button>
          )}
        </div>
        </div>
      </section>

      {/* Danger zone: reset this device */}
      <section className="mt-6 space-y-2 rounded-2xl border border-danger/40 p-4">
        <h3 className="text-sm font-semibold text-danger">Reset app</h3>
        <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
          Restart this device like a brand-new account: permanently delete all decks, cards, notes, reviews, progress,
          custom simulations, saved customizations, paired devices, PIN lock, and AI provider keys. Settings return to
          defaults and you'll see first-time setup again. This can't be undone — back up anything you need first.
        </p>
        <Button
          variant="danger"
          size="sm"
          onClick={() => {
            const ok = window.confirm(
              'Reset this app to a brand-new account on this device?\n\nThis permanently deletes all local data (decks, notes, progress, custom scenarios, settings, AI keys, paired devices, PIN). It cannot be undone.',
            )
            if (ok) void resetApp()
          }}
        >
          Reset app & start fresh
        </Button>
      </section>

      {/* Save bar */}
      <div className="sticky bottom-4 mt-6 flex items-center justify-end gap-2 rounded-2xl border border-border bg-surface-raised/90 p-4 shadow-lift  dark:border-border-dark dark:bg-surface-dark-raised/90">
        {saved && (
          <span className="inline-flex items-center gap-1 text-[13px] text-success">
            <CheckCircle2 className="h-4 w-4" />
            Saved
          </span>
        )}
        <Button variant="outline" onClick={() => setDraft(settings)} disabled={saving}>
          Discard
        </Button>
        <Button onClick={save} loading={saving}>
          Save settings
        </Button>
      </div>
    </div>
  )
}

/** One editable fallback provider row. */
function FallbackRow({
  index,
  value,
  onChange,
  onRemove,
}: {
  index: number
  value: ProviderConfig
  onChange: (next: ProviderConfig) => void
  onRemove: () => void
}) {
  const preset = presetById(value.presetId)
  const inputCls =
    'h-9 w-full rounded-lg border border-border bg-surface-raised px-2.5 text-[13px] outline-none focus:border-brand-400 dark:border-border-dark dark:bg-surface-dark-raised'

  return (
    <div className="rounded-xl border border-border p-4 dark:border-border-dark">
      <div className="flex items-center gap-2">
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-500/15 text-[11px] font-bold text-brand-600 dark:text-brand-300">
          {index + 1}
        </span>

        <Select
          value={value.presetId}
          onChange={(v) => {
            const p = presetById(v)
            onChange({
              ...value,
              presetId: v,
              kind: p?.transport ?? value.kind,
              baseUrl: p?.baseUrl ?? value.baseUrl,
              model: p?.model ?? '',
              apiKey: '',
            })
          }}
          ariaLabel="Fallback provider"
          options={PRESETS.map((p) => ({ value: p.id, label: p.label }))}
          className="flex-1"
        />

        <button
          onClick={onRemove}
          className="shrink-0 rounded-lg p-1.5 text-ink-faint transition-colors hover:bg-danger/10 hover:text-danger"
          aria-label={`Remove ${preset?.label ?? value.presetId} fallback`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <input
          value={value.model}
          onChange={(e) => onChange({ ...value, model: e.target.value })}
          placeholder="Model"
          aria-label="Fallback model"
          className={cn(inputCls, 'font-mono text-xs')}
        />
        <input
          value={value.apiKey}
          onChange={(e) => onChange({ ...value, apiKey: e.target.value })}
          placeholder="API key"
          aria-label="Fallback API key"
          autoComplete="off"
          className={cn(inputCls, 'font-mono text-xs')}
        />
        <button
          onClick={() => preset && window.open(preset.signupUrl, '_blank', 'noopener')}
          disabled={!preset}
          className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-border px-2 text-[11px] text-ink-muted transition-colors hover:bg-surface disabled:opacity-40 dark:border-border-dark dark:hover:bg-surface-dark-raised"
        >
          Get key
          <ExternalLink className="h-3 w-3" />
        </button>
      </div>
    </div>
  )
}
