import type { AppSettings } from '@shared/types'

/** Mirrors the main-process defaults; used only before settings load. */
export const DEFAULT_SETTINGS: AppSettings = {
  provider: {
    kind: 'openai',
    presetId: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-3.5-flash',
    apiKey: '',
    temperature: 0.4,
  },
  fallbacks: [
    {
      kind: 'openai',
      presetId: 'groq',
      baseUrl: 'https://api.groq.com/openai/v1',
      model: 'llama-3.3-70b-versatile',
      apiKey: '',
      temperature: 0.4,
    },
    {
      kind: 'openai',
      presetId: 'cerebras',
      baseUrl: 'https://api.cerebras.ai/v1',
      model: 'llama3.1-8b',
      apiKey: '',
      temperature: 0.4,
    },
  ],
  theme: 'system',
  style: 'clay',
  voicePack: 'us-female',
  activityStat: 'semicircle',
  cardsPerChunk: 8,
  chunkSize: 6000,
}
