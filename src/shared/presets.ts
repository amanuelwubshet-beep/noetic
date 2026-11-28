/**
 * Ready-made provider presets.
 *
 * Users should be able to pick a service and start working, rather than
 * hunting through provider docs for a base URL and a model id.
 */

export interface ProviderPreset {
  /** Stable id used in the UI and stored in settings. */
  id: string
  /** Which transport handles this service. */
  transport: 'ollama' | 'openai' | 'gemini' | 'anthropic' | 'opencode'
  label: string
  /** Where to get an API key. */
  signupUrl: string
  /** Sensible default model. */
  model: string
  /** Base URL, already normalized for the transport. */
  baseUrl: string
  /** Requires a key from the user. */
  needsKey: boolean
  /** Short note about cost/quality, shown under the label. */
  note: string
  /**
   * `free` is usable at no cost; `paid` bills per token. Drives the badge.
   */
  pricing: 'free' | 'freemium' | 'paid'
}

export const PRESETS: ProviderPreset[] = [
  {
    id: 'opencode',
    transport: 'opencode',
    label: 'OpenCode (this computer)',
    signupUrl: 'https://opencode.ai',
    model: '',
    baseUrl: 'opencode://local',
    needsKey: false,
    note: 'Uses the OpenCode account already signed in. No key, but slower.',
    pricing: 'freemium',
  },
  {
    id: 'ollama',
    transport: 'ollama',
    label: 'Ollama',
    signupUrl: 'https://ollama.com/download',
    model: 'gemma3:4b',
    baseUrl: 'http://localhost:11434',
    needsKey: false,
    note: 'Runs on your own machine. Free and private, but slower.',
    pricing: 'free',
  },
  {
    id: 'openai',
    transport: 'openai',
    label: 'OpenAI',
    signupUrl: 'https://platform.openai.com/api-keys',
    model: 'gpt-4o-mini',
    baseUrl: 'https://api.openai.com/v1',
    needsKey: true,
    note: 'Strongest card quality. Paid per token.',
    pricing: 'paid',
  },
  {
    id: 'gemini',
    transport: 'gemini',
    label: 'Google Gemini',
    signupUrl: 'https://aistudio.google.com/apikey',
    model: 'gemini-3.5-flash',
    baseUrl: 'https://generativelanguage.googleapis.com',
    needsKey: true,
    note: 'Very fast with a generous free tier.',
    pricing: 'freemium',
  },
  {
    id: 'anthropic',
    transport: 'anthropic',
    label: 'Anthropic Claude',
    signupUrl: 'https://console.anthropic.com/settings/keys',
    model: 'claude-haiku-5-5',
    baseUrl: 'https://api.anthropic.com/v1',
    needsKey: true,
    note: 'Claude models. Haiku is fast and cheap for card generation; Sonnet and Opus write sharper questions.',
    pricing: 'paid',
  },
  {
    id: 'groq',
    transport: 'openai',
    label: 'Groq',
    signupUrl: 'https://console.groq.com/keys',
    model: 'llama-3.3-70b-versatile',
    baseUrl: 'https://api.groq.com/openai/v1',
    needsKey: true,
    note: 'Free tier, extremely fast, open models.',
    pricing: 'freemium',
  },
  {
    id: 'openrouter',
    transport: 'openai',
    label: 'OpenRouter',
    signupUrl: 'https://openrouter.ai/keys',
    model: 'google/gemini-2.5-flash',
    baseUrl: 'https://openrouter.ai/api/v1',
    needsKey: true,
    note: 'One key, hundreds of models, many free ones.',
    pricing: 'freemium',
  },
  {
    id: 'together',
    transport: 'openai',
    label: 'Together AI',
    signupUrl: 'https://api.together.ai/settings/api-keys',
    model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    baseUrl: 'https://api.together.xyz/v1',
    needsKey: true,
    note: 'Good open models at low cost.',
    pricing: 'paid',
  },
  {
    id: 'cerebras',
    transport: 'openai',
    label: 'Cerebras',
    signupUrl: 'https://cloud.cerebras.ai',
    model: 'llama3.1-8b',
    baseUrl: 'https://api.cerebras.ai/v1',
    needsKey: true,
    note: 'Very fast inference, free developer tier.',
    pricing: 'freemium',
  },
  {
    id: 'lmstudio',
    transport: 'openai',
    label: 'LM Studio',
    signupUrl: 'https://lmstudio.ai',
    model: '',
    baseUrl: 'http://localhost:1234/v1',
    needsKey: false,
    note: 'Local models through a desktop app. No key needed.',
    pricing: 'free',
  },
]

export function presetById(id: string): ProviderPreset | undefined {
  return PRESETS.find((p) => p.id === id)
}

/** Find the preset matching a saved provider config, if any. */
export function matchPreset(
  transport: string,
  baseUrl: string,
): ProviderPreset | undefined {
  const norm = baseUrl.replace(/\/+$/, '').toLowerCase()
  return PRESETS.find(
    (p) => p.transport === transport && p.baseUrl.replace(/\/+$/, '').toLowerCase() === norm,
  )
}
