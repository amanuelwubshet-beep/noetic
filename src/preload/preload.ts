/**
 * Context-isolated bridge. The renderer gets exactly this surface and nothing
 * else — no Node, no ipcRenderer, no fs.
 */
import { contextBridge, ipcRenderer } from 'electron'
import type {
  AmexApi,
  AppSettings,
  ExportFormat,
  GenerateOptions,
  GenerateProgress,
  ParsedPdf,
  ProviderConfig,
  ReviewLogEntry,
  ReviewState,
  Card,
  Deck,
  Note,
} from '../shared/types'
import type { SpeechResult } from '../main/speech'

const api: AmexApi = {
  getDecks: () => ipcRenderer.invoke('decks:list'),
  readBook: (deckId: string): Promise<Uint8Array> => ipcRenderer.invoke('book:read', deckId),
  onDataChanged: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on('data:changed', handler)
    return () => ipcRenderer.removeListener('data:changed', handler)
  },
  getDeck: (deckId: string) => ipcRenderer.invoke('decks:get', deckId),
  createDeck: (input) => ipcRenderer.invoke('decks:create', input),
  deleteDeck: (deckId: string) => ipcRenderer.invoke('decks:delete', deckId),
  renameDeck: (deckId: string, title: string) => ipcRenderer.invoke('decks:rename', deckId, title),

  pickPdf: () => ipcRenderer.invoke('pdf:pick'),
  parsePdf: (path: string): Promise<ParsedPdf> => ipcRenderer.invoke('pdf:parse', path),

  generate: (opts: GenerateOptions) => ipcRenderer.invoke('generate:start', opts),
  cancelGenerate: (deckId: string) => ipcRenderer.invoke('generate:cancel', deckId),

  onGenerateProgress: (cb: (p: GenerateProgress) => void) => {
    const handler = (_e: unknown, payload: GenerateProgress) => cb(payload)
    ipcRenderer.on('generate:progress', handler)
    return () => ipcRenderer.removeListener('generate:progress', handler)
  },

  reviewCard: (cardId: string, correct: boolean, durationMs: number): Promise<Card | null> =>
    ipcRenderer.invoke('review:card', cardId, correct, durationMs),
  resetDeckProgress: (deckId: string) => ipcRenderer.invoke('review:reset', deckId),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s: AppSettings) => ipcRenderer.invoke('settings:save', s),
  revealKey: () => ipcRenderer.invoke('settings:revealKey'),
  revealProviderKey: (presetId: string) =>
    ipcRenderer.invoke('settings:revealKey', presetId),
  listOllamaModels: (baseUrl?: string): Promise<string[]> =>
    ipcRenderer.invoke('ollama:models', baseUrl),
  listGeminiModels: (): Promise<string[]> => ipcRenderer.invoke('gemini:models'),
  benchmarkProviders: () => ipcRenderer.invoke('llm:benchmark'),
  testProvider: (cfg: ProviderConfig) => ipcRenderer.invoke('llm:test', cfg),

  exportDeck: ({ format, deckId }: ExportFormat) =>
    ipcRenderer.invoke('export:deck', deckId, format),

  getReviews: (): Promise<ReviewLogEntry[]> => ipcRenderer.invoke('reviews:list'),
  getProgress: (): Promise<Record<string, ReviewState>> => ipcRenderer.invoke('progress:all'),

  getNotes: (): Promise<Note[]> => ipcRenderer.invoke('notes:list'),
  saveNote: (note) => ipcRenderer.invoke('notes:save', note),
  deleteNote: (noteId: string) => ipcRenderer.invoke('notes:delete', noteId),

  speak: (text: string, pack?: string): Promise<SpeechResult> => ipcRenderer.invoke('speech:speak', text, pack),
  stopSpeech: (): Promise<void> => ipcRenderer.invoke('speech:stop'),
  explainCard: (cardId: string): Promise<{ ok: boolean; text: string }> =>
    ipcRenderer.invoke('explain:card', cardId),

  syncStartPairing: (role?: 'phone' | 'controller'): Promise<{ qr: string; code: string; expiresAt: number; addresses: string[] }> =>
    ipcRenderer.invoke('sync:start-pairing', role),
  syncStatus: (): Promise<{ running: boolean; port: number; addresses: string[] }> =>
    ipcRenderer.invoke('sync:status'),
  syncDevices: (): Promise<{ id: string; name: string; role: 'phone' | 'controller'; createdAt: string; lastSync: string | null }[]> =>
    ipcRenderer.invoke('sync:devices'),
  syncUnpair: (id: string): Promise<void> => ipcRenderer.invoke('sync:unpair', id),
  checkPracticeAnswer: (input: { card: { front: string; back: string; options?: string[]; explanation?: string }; answer: string }): Promise<{ ok: boolean; text: string }> =>
    ipcRenderer.invoke('practice:check', input),
  generateTopicDeck: (opts: { topic: string; count: number; difficulty: 'easy' | 'medium' | 'hard' }): Promise<{ ok: boolean; text: string }> =>
    ipcRenderer.invoke('topic:generate', opts),
  askQuestion: (question: string): Promise<{ ok: boolean; text: string }> =>
    ipcRenderer.invoke('ask:question', question),
  simDraft: (input) => ipcRenderer.invoke('sim:draft', input),
  resetApp: () => ipcRenderer.invoke('app:reset'),

  platform: process.platform,
}

contextBridge.exposeInMainWorld('amex', api)

export type { Deck }
