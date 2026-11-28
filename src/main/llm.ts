/**
 * LLM provider abstraction.
 *
 * One router, three transports: Ollama (local), any OpenAI-compatible
 * endpoint (OpenAI, Groq, OpenRouter, Together, LM Studio), and Gemini.
 * All three return plain text; JSON extraction and validation happen upstream.
 */
import { spawn } from 'node:child_process'
import { access, constants } from 'node:fs/promises'
import { join } from 'node:path'
import type { ProviderConfig, ProviderSpeed } from '../shared/types'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export class LlmError extends Error {
  constructor(
    message: string,
    readonly hint?: string,
  ) {
    super(message)
    this.name = 'LlmError'
  }
}

/**
 * Send a chat request, retrying transient upstream failures.
 *
 * Hosted models rate-limit and shed load routinely; generating a whole
 * textbook means many sequential calls, so a single 503 must not abort the
 * run. Only 408/429/5xx and network errors are retried — a 401 or a malformed
 * request will never succeed on a second try.
 */
export async function chat(
  cfg: ProviderConfig,
  messages: ChatMessage[],
  signal?: AbortSignal,
  attempts = 4,
): Promise<string> {
  let lastError: unknown

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await dispatch(cfg, messages, signal)
    } catch (err) {
      lastError = err

      // A cancelled run must not be retried.
      if (signal?.aborted) throw err

      const retryable =
        err instanceof TransientError || isNetworkError(err)
      if (!retryable || attempt === attempts) throw err

      // Honor the server's Retry-After when it sent one; otherwise back off.
      const hinted = err instanceof TransientError ? err.retryAfterMs : undefined
      await sleep(hinted ?? backoffMs(attempt), signal)
    }
  }

  throw lastError
}

function dispatch(
  cfg: ProviderConfig,
  messages: ChatMessage[],
  signal?: AbortSignal,
): Promise<string> {
  switch (cfg.kind) {
    case 'ollama':
      return chatOllama(cfg, messages, signal)
    case 'openai':
      return chatOpenAI(cfg, messages, signal)
    case 'gemini':
      return chatGemini(cfg, messages, signal)
    case 'anthropic':
      return chatAnthropic(cfg, messages, signal)
    case 'opencode':
      return chatOpenCode(cfg, messages, signal)
    default:
      throw new LlmError(`Unknown provider: ${(cfg as ProviderConfig).kind}`)
  }
}

/** Raised for failures worth retrying: rate limits, overload, timeouts. */
class TransientError extends LlmError {
  constructor(message: string, hint?: string, readonly retryAfterMs?: number) {
    super(message, hint)
    this.name = 'TransientError'
  }
}

/** Exponential backoff with jitter, capped at 20s. */
function backoffMs(attempt: number): number {
  const base = Math.min(20_000, 1_500 * 2 ** (attempt - 1))
  return base + Math.random() * 400
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)

    function onAbort() {
      clearTimeout(timer)
      reject(new Error('Cancelled'))
    }

    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer)
        reject(new Error('Cancelled'))
        return
      }
      signal.addEventListener('abort', onAbort, { once: true })
    }
  })
}

/** Connection-level failures that a retry can plausibly fix. */
function isNetworkError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  const msg = `${err.message} ${(err as { cause?: unknown }).cause ?? ''}`
  return /fetch failed|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|ECONNREFUSED|socket hang up|network/i.test(
    msg,
  )
}

/**
 * Pull a human-readable message out of a provider's error body, which is
 * usually JSON but not always.
 */
export function extractApiError(body: string): string {
  try {
    const parsed = JSON.parse(body)
    return (
      parsed?.error?.message ??
      parsed?.message ??
      parsed?.error ??
      body.slice(0, 200)
    )
  } catch {
    return body.slice(0, 200).trim() || 'no details'
  }
}

/** Rate-limit hint some providers return as a Retry-After header. */
function retryAfterMs(res: Response): number | undefined {
  const h = res.headers.get('retry-after')
  if (!h) return undefined
  const seconds = Number(h)
  if (Number.isFinite(seconds)) return Math.min(30_000, seconds * 1000)
  const date = Date.parse(h)
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now())
}

/**
 * Distinguish a momentary rate limit from an exhausted account quota.
 *
 * Both surface as 429, but a quota failure needs the user to upgrade or wait
 * for a new billing period — retrying it just burns minutes and quota.
 */
function isQuotaExhausted(detail: string): boolean {
  if (/\bquota\b|\bbilling\b|\bplan\b|insufficient_quota|payment required/i.test(detail)) {
    return true
  }
  return false
}

function requireModel(cfg: ProviderConfig): string {
  if (!cfg.model?.trim()) {
    throw new LlmError('No model selected', 'Pick a model in Settings.')
  }
  return cfg.model.trim()
}

/* ------------------------------- Ollama ------------------------------- */

async function chatOllama(
  cfg: ProviderConfig,
  messages: ChatMessage[],
  signal?: AbortSignal,
): Promise<string> {
  const model = requireModel(cfg)
  const base = (cfg.baseUrl || 'http://localhost:11434').replace(/\/+$/, '')

  const res = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      // Nudges gemma/llama toward emitting parseable JSON.
      format: 'json',
      options: {
        temperature: cfg.temperature,
        num_predict: 4096,
      },
    }),
  })

  if (!res.ok) {
    const detail = await safeText(res)
    if (res.status === 404) {
      throw new LlmError(
        `Model "${model}" not found in Ollama`,
        `Run: ollama pull ${model}`,
      )
    }
    // Ollama gives 500 while a model is still loading into memory.
    if (res.status === 429 || res.status >= 500) {
      throw new TransientError(`Ollama is busy (${res.status})`, extractApiError(detail), retryAfterMs(res))
    }
    throw new LlmError(`Ollama request failed (${res.status})`, detail)
  }

  const data = (await res.json()) as { message?: { content?: string }; error?: string }
  if (data.error) throw new LlmError(`Ollama error: ${data.error}`)
  return data.message?.content ?? ''
}

/* ---------------------------- OpenAI-compatible ----------------------- */

async function chatOpenAI(
  cfg: ProviderConfig,
  messages: ChatMessage[],
  signal?: AbortSignal,
): Promise<string> {
  const model = requireModel(cfg)
  const base = normalizeOpenAiBase(cfg.baseUrl)

  if (!cfg.apiKey) {
    throw new LlmError('Missing API key', 'Add one in Settings for this provider.')
  }

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    signal,
    body: JSON.stringify({
      model,
      messages,
      temperature: cfg.temperature,
      max_tokens: 4096,
      response_format: { type: 'json_object' },
    }),
  })

  if (!res.ok) {
    const detail = extractApiError(await safeText(res))
    if (res.status === 401 || res.status === 403) {
      throw new LlmError('Authentication failed', `Check your API key. (${detail})`)
    }
    if (res.status === 404) {
      throw new LlmError(`Unknown endpoint: ${base}`, detail)
    }
    if (res.status === 408) {
      throw new TransientError('Request timed out', detail)
    }
    if (res.status === 429) {
      if (isQuotaExhausted(detail)) {
        throw new LlmError(
          'API quota exhausted',
          `${detail} — top up the account or check your plan limits, then retry.`,
        )
      }
      throw new TransientError('Rate limited', detail, retryAfterMs(res))
    }
    if (res.status >= 500) {
      throw new TransientError(`Request failed (${res.status})`, detail, retryAfterMs(res))
    }
    throw new LlmError(`Request failed (${res.status})`, detail)
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[]
    error?: { message?: string }
  }
  if (data.error?.message) throw new LlmError(data.error.message)
  return data.choices?.[0]?.message?.content ?? ''
}

/* -------------------------------- Gemini ------------------------------ */

async function chatGemini(
  cfg: ProviderConfig,
  messages: ChatMessage[],
  signal?: AbortSignal,
): Promise<string> {
  const model = requireModel(cfg)
  if (!cfg.apiKey) {
    throw new LlmError('Missing Gemini API key', 'Add one in Settings.')
  }

  // Gemini splits system text out from the conversation turns.
  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n')
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }))

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent`

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': cfg.apiKey,
    },
    signal,
    body: JSON.stringify({
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents,
      generationConfig: {
        temperature: cfg.temperature,
        maxOutputTokens: 4096,
        responseMimeType: 'application/json',
      },
    }),
  })

  if (!res.ok) {
    const detail = extractApiError(await safeText(res))
    if (res.status === 400 && /no longer available/i.test(detail)) {
      // Google retires model ids; the error names the replacement.
      throw new LlmError(`Model "${model}" is no longer available`, detail)
    }
    if (res.status === 401 || res.status === 403) {
      throw new LlmError('Authentication failed', `Check your API key. (${detail})`)
    }
    if (res.status === 429) {
      if (isQuotaExhausted(detail)) {
        throw new LlmError(
          'API quota exhausted',
          `${detail} — top up the account or wait for the quota to reset, then retry.`,
        )
      }
      throw new TransientError('Rate limited', detail, retryAfterMs(res))
    }
    if (res.status >= 500) {
      throw new TransientError(`Gemini is busy (${res.status})`, detail, retryAfterMs(res))
    }
    throw new LlmError(`Gemini request failed (${res.status})`, detail)
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[]
    error?: { message?: string }
  }
  if (data.error?.message) throw new LlmError(data.error.message)
  return (
    data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
  )
}

/**
 * Try each provider in turn until one succeeds.
 *
 * Hosted services throttle unpredictably, and a single quota error should
 * never abort a run another configured provider could finish. The winner is
 * reported back so callers can stop paying the failover tax on every chunk.
 */
export async function chatWithFailover(
  cfgs: ProviderConfig[],
  messages: ChatMessage[],
  signal?: AbortSignal,
): Promise<{ text: string; used: ProviderConfig; index: number }> {
  if (cfgs.length === 0) {
    throw new LlmError('No AI provider configured', 'Pick a provider in Settings.')
  }

  const errors: string[] = []

  for (let i = 0; i < cfgs.length; i++) {
    const cfg = cfgs[i]
    if (signal?.aborted) throw new Error('Cancelled')

    try {
      const text = await chat(cfg, messages, signal)
      return { text, used: cfg, index: i }
    } catch (err) {
      if (signal?.aborted) throw err

      const label = cfg.presetId || cfg.kind
      errors.push(
        err instanceof TransientError
          ? `${label}: busy`
          : `${label}: ${(err as Error).message}`,
      )

      // Keep going: a different provider may still work.
      if (i === cfgs.length - 1) {
        throw new LlmError(
          `All providers failed — ${errors.join('; ')}`,
          'Add a fallback provider in Settings so one rate-limited key does not stop generation.',
        )
      }
    }
  }

  throw new LlmError('All providers failed', errors.join('; '))
}

/**
 * Time one representative generation call for each provider.
 *
 * Uses the real prompt shape rather than a toy request, so the ranking
 * reflects actual card-generation cost.
 */
export async function benchmark(
  cfgs: ProviderConfig[],
  signal?: AbortSignal,
): Promise<ProviderSpeed[]> {
  const messages: ChatMessage[] = [
    { role: 'system', content: 'Reply with a single JSON object and nothing else.' },
    {
      role: 'user',
      content: 'Return exactly this JSON and nothing else:\n{"cards":[{"type":"flashcard","front":"What is the powerhouse of the cell?","back":"The mitochondrion, which produces ATP."}]}',
    },
  ]

  const results = await Promise.all(
    cfgs.map(async (cfg): Promise<ProviderSpeed> => {
      const label = cfg.presetId || cfg.kind
      const started = Date.now()

      try {
        await chat(cfg, messages, signal)
        const ms = Date.now() - started
        // One benchmark call stands in for one chunk of ~8 cards.
        return {
          presetId: cfg.presetId,
          label,
          ok: true,
          ms,
          cardsPerMinute: Math.round((8 / (ms / 60000)) * 10) / 10,
          message: 'Responded successfully',
        }
      } catch (err) {
        return {
          presetId: cfg.presetId,
          label,
          ok: false,
          ms: Date.now() - started,
          cardsPerMinute: 0,
          message:
            err instanceof TransientError
              ? 'Busy / rate limited'
              : (err as Error).message,
        }
      }
    }),
  )

  // Fastest working provider first.
  return results.sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1
    return a.ms - b.ms
  })
}

/* ------------------------------- Anthropic ----------------------------- */

const ANTHROPIC_VERSION = '2023-06-01'

/**
 * Anthropic Messages API (Claude).
 *
 * Claude takes the system prompt as a top-level field rather than a message,
 * and rejects empty turns, so those are dropped. It has no JSON response mode;
 * the shared prompt already demands JSON and extractJson() tolerates fences.
 */
async function chatAnthropic(
  cfg: ProviderConfig,
  messages: ChatMessage[],
  signal?: AbortSignal,
): Promise<string> {
  const model = requireModel(cfg)
  if (!cfg.apiKey) {
    throw new LlmError('Missing Anthropic API key', 'Add one in Settings for this provider.')
  }
  const base = (cfg.baseUrl || 'https://api.anthropic.com/v1').replace(/\/+$/, '')

  const system = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n\n')
  const turns = messages
    .filter((m) => m.role !== 'system' && m.content.trim().length > 0)
    .map((m) => ({
      role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content: m.content,
    }))

  const res = await fetch(`${base}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': cfg.apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
    },
    signal,
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      // Anthropic accepts temperatures only in [0, 1].
      temperature: Math.min(1, Math.max(0, cfg.temperature)),
      ...(system ? { system } : {}),
      messages: turns,
    }),
  })

  if (!res.ok) {
    const detail = extractApiError(await safeText(res))
    if (res.status === 401 || res.status === 403) {
      throw new LlmError('Authentication failed', `Check your API key. (${detail})`)
    }
    if (res.status === 404) {
      throw new LlmError(`Model "${model}" not found`, detail)
    }
    if (res.status === 400 && /credit balance|billing/i.test(detail)) {
      throw new LlmError(
        'Anthropic account has no credit',
        'Add credit at console.anthropic.com, or pick another provider in Settings.',
      )
    }
    if (res.status === 408) {
      throw new TransientError('Request timed out', detail)
    }
    if (res.status === 429) {
      if (isQuotaExhausted(detail)) {
        throw new LlmError(
          'API quota exhausted',
          `${detail} — check your Anthropic spend limits, then retry.`,
        )
      }
      throw new TransientError('Rate limited', detail, retryAfterMs(res))
    }
    // 529 is Anthropic's "overloaded" status; retrying usually succeeds.
    if (res.status === 529 || res.status >= 500) {
      throw new TransientError(`Claude is busy (${res.status})`, detail, retryAfterMs(res))
    }
    throw new LlmError(`Anthropic request failed (${res.status})`, detail)
  }

  const data = (await res.json()) as {
    content?: { type: string; text?: string }[]
    error?: { message?: string }
  }
  if (data.error?.message) throw new LlmError(data.error.message)
  return (data.content ?? [])
    .filter((b) => b.type === 'text')
    .map((b) => b.text ?? '')
    .join('')
}

/* ------------------------------- OpenCode ------------------------------ */

/**
 * Provider backed by the locally installed `opencode` CLI.
 *
 * `opencode run` is OpenCode's documented headless entry point: it takes a
 * prompt, uses whatever account the CLI is already signed into, and prints the
 * reply to stdout. That means this provider needs no API key of its own — it
 * reuses the machine's existing OpenCode login.
 *
 * It is also the slowest option: each call boots a CLI process, so expect
 * seconds of startup before any generation happens.
 */
async function chatOpenCode(
  cfg: ProviderConfig,
  messages: ChatMessage[],
  signal?: AbortSignal,
): Promise<string> {
  const model = requireModel(cfg)
  const prompt = messages
    .map((m) => (m.role === 'system' ? m.content : m.content))
    .join('\n\n---\n\n')

  const bin = await findOpenCodeBinary()
  if (!bin) {
    throw new LlmError(
      'OpenCode CLI not found',
      'Install OpenCode (https://opencode.ai) or pick another provider in Settings.',
    )
  }

  const timeoutMs = 10 * 60_000

  return new Promise<string>((resolve, reject) => {
    const child = spawn(bin, ['run', '--model', model, prompt], {
      env: { ...process.env, NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    let out = ''
    let err = ''
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(
        new TransientError('OpenCode timed out', `No reply after ${timeoutMs / 1000}s`),
      )
    }, timeoutMs)

    const onAbort = () => child.kill('SIGTERM')
    signal?.addEventListener('abort', onAbort, { once: true })

    child.stdout.on('data', (d) => (out += d.toString()))
    child.stderr.on('data', (d) => (err += d.toString()))

    child.on('error', (e) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      reject(new LlmError('Could not start OpenCode', e.message))
    })

    child.on('close', (code) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)

      const text = stripAnsi(out).trim()
      const problem = detectOpenCodeFailure(err)

      if (problem) {
        clearTimeout(timer)
        reject(problem)
        return
      }

      if (code !== 0 && !text) {
        reject(new LlmError('OpenCode failed', stripAnsi(err).slice(0, 300) || `exit ${code}`))
        return
      }

      resolve(text)
    })
  })
}

/** Cache the binary lookup; it touches the filesystem. */
let openCodeBin: string | null | undefined

async function findOpenCodeBinary(): Promise<string | null> {
  if (openCodeBin !== undefined) return openCodeBin

  const candidates = [
    process.env.OPENCODE_BIN,
    join(process.env.HOME ?? '', '.opencode/bin/opencode'),
    '/usr/local/bin/opencode',
    '/usr/bin/opencode',
  ].filter(Boolean) as string[]

  for (const c of candidates) {
    try {
      await access(c, constants.X_OK)
      openCodeBin = c
      return c
    } catch {
      /* keep looking */
    }
  }

  openCodeBin = null
  return null
}

/** ANSI colour codes make CLI output hard to read as JSON. */
function stripAnsi(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\x1B\[[0-9;]*[A-Za-z]/g, '')
}

/**
 * Turn OpenCode's CLI error output into a typed failure.
 *
 * Credit and policy problems are permanent — retrying burns time — so they are
 * raised as non-transient errors with an actionable hint.
 */
function detectOpenCodeFailure(stderr: string): LlmError | TransientError | null {
  const text = stripAnsi(stderr).toLowerCase()
  if (!text.trim()) return null

  if (text.includes('insufficient') || text.includes('insufficient account funds')) {
    return new LlmError(
      'OpenCode account has no credit',
      'Top up OpenCode, or pick another provider in Settings.',
    )
  }
  if (text.includes('age confirmation') || text.includes('verify your age')) {
    return new LlmError(
      'Model blocked pending age confirmation',
      'Confirm your age in the provider settings, or pick another model.',
    )
  }
  if (text.includes('deprecated')) {
    return new LlmError('Model is deprecated', 'Choose a different model in Settings.')
  }
  if (text.includes('upstream request failed') || text.includes('rate limit')) {
    return new TransientError('OpenCode upstream is busy', stripAnsi(stderr).slice(0, 200))
  }
  return null
}

/* -------------------------------- Helpers ------------------------------ */

/**
 * Normalize the many ways a user or docs page might express an
 * OpenAI-compatible endpoint into a bare base ending in `/v1`.
 *
 * Accepts: api.openai.com, api.openai.com/v1, https://api.openai.com/v1/,
 * https://api.openai.com/v1/chat/completions
 */
export function normalizeOpenAiBase(raw?: string): string {
  let url = (raw || 'https://api.openai.com/v1').trim()

  if (!/^https?:\/\//i.test(url)) url = `https://${url}`
  url = url.replace(/\/+$/, '')

  // Strip a trailing /chat/completions if the user pasted the full endpoint.
  url = url.replace(/\/chat\/completions$/i, '')

  // Append /v1 when the host is bare or already has a /v1 segment.
  if (!/\/v\d+$/i.test(url)) url = `${url}/v1`

  return url
}

async function safeText(res: Response): Promise<string> {
  try {
    // Keep the whole body (up to a sane cap) so JSON error messages still parse;
    // callers trim the human-readable text themselves.
    const t = await res.text()
    return t.slice(0, 4000)
  } catch {
    return res.statusText
  }
}

/** List locally installed Ollama models. */
export async function listOllamaModels(baseUrl?: string): Promise<string[]> {
  const base = (baseUrl || 'http://localhost:11434').replace(/\/+$/, '')
  try {
    const res = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(4000) })
    if (!res.ok) return []
    const data = (await res.json()) as { models?: { name: string }[] }
    return (data.models ?? []).map((m) => m.name).sort()
  } catch {
    return []
  }
}

/**
 * List Gemini models this key can actually call.
 *
 * Google's lineup changes often and older model ids start returning
 * "no longer available", so discovering them beats hardcoding a default.
 * Returns only chat-capable, non-preview models, newest first.
 */
export async function listGeminiModels(apiKey: string): Promise<string[]> {
  if (!apiKey) return []

  try {
    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models',
      { headers: { 'x-goog-api-key': apiKey }, signal: AbortSignal.timeout(10_000) },
    )
    if (!res.ok) return []

    const data = (await res.json()) as {
      models?: { name: string; supportedGenerationMethods?: string[] }[]
    }

    return (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''))
      .filter((name) => /^(gemini|gemma)/i.test(name))
      .sort()
      .reverse()
  } catch {
    return []
  }
}

/**
 * Clean a model reply for display: unwrap JSON replies such as {"reply": "..."}
 * or {"message": "..."} to their text, then strip quotes, braces, brackets and
 * markdown symbols. Math operators (+ - = ^ * / %) and ordinary punctuation are kept.
 */
export function cleanReply(raw: string): string {
  let text = raw.trim()
  try {
    const parsed = JSON.parse(text)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const obj = parsed as Record<string, unknown>
      const keys = Object.keys(obj)
      // A single-key reply such as {"reply": "ok"} is unwrapped to its value.
      const value = keys.length === 1 ? obj[keys[0]] : obj.message ?? obj.text ?? parsed
      text = typeof value === 'string' ? value : JSON.stringify(value)
    }
  } catch {
    // Not JSON: keep the text as-is.
  }
  return text
    .replace(/[{}[\]"'`“”‘’<>|\\~#_@$&*]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
}

/** Probe a provider with a trivial request to validate config. */
export async function testProvider(cfg: ProviderConfig): Promise<{
  ok: boolean
  message: string
}> {
  try {
    const out = await chat(
      cfg,
      [{ role: 'user', content: 'Reply with the single word: ok' }],
      AbortSignal.timeout(30_000),
    )
    const shown = cleanReply(out)
    if (!shown) return { ok: false, message: 'Empty response from provider.' }
    return { ok: true, message: `Connected. Response: ${shown.slice(0, 40)}` }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) }
  }
}
