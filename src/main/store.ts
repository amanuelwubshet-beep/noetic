/**
 * Atomic JSON file store. One directory under userData, human-readable files
 * that survive a bad crash instead of a corrupt SQLite blob.
 */
import { app, safeStorage } from 'electron'
import { readFile, writeFile, mkdir, rename, unlink } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { welcomeNote } from './welcomeNote'
import type {
  AppSettings,
  Deck,
  Note,
  ProviderConfig,
  ReviewLogEntry,
  ReviewState,
  StoreShape,
} from '../shared/types'
import type { SyncPayload } from '../shared/syncMerge'

const DATA_VERSION = 1

export const DEFAULT_SETTINGS: AppSettings = {
  provider: {
    kind: 'openai',
    // Default to a hosted provider so the app works without a local install;
    // Settings makes switching to Ollama one click.
    presetId: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-3.5-flash',
    apiKey: '',
    temperature: 0.4,
  },
  // Free-tier cloud providers tried, in order, when the primary is throttled.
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
  theme: 'light',
  style: 'clay',
  voicePack: 'us-female',
  activityStat: 'semicircle',
  cardsPerChunk: 8,
  chunkSize: 6000,
}

export class Store {
  private data: StoreShape = {
    decks: [],
    settings: DEFAULT_SETTINGS,
    reviews: [],
    progress: {},
    notes: [],
  }

  /** deckId -> ISO time the deck was deleted (spreads to every copy on sync). */
  private deleted: Record<string, string> = {}
  /** deckId -> ISO time the deck's progress was reset (spreads to every copy on sync). */
  private resets: Record<string, string> = {}

  private dir = ''
  private loaded = false
  private writeQueue: Promise<void> = Promise.resolve()

  async init(): Promise<void> {
    if (this.loaded) return
    this.dir = app.getPath('userData')

    if (!existsSync(this.dir)) {
      await mkdir(this.dir, { recursive: true })
    }

    // Decks can be large; keep them in their own file so settings reads stay cheap.
    await Promise.all([this.loadDecks(), this.loadSidecar()])
    this.loaded = true
  }

  private get decksPath(): string {
    return join(this.dir, 'decks.json')
  }
  private get sidecarPath(): string {
    return join(this.dir, 'state.json')
  }

  private async loadDecks(): Promise<void> {
    const raw = await this.readJson<{ decks: Deck[] }>(this.decksPath)
    this.data.decks = (raw?.decks ?? []).map((d) => ({
      ...d,
      // Decks saved before units existed still need to load.
      units: Array.isArray(d.units) ? d.units : [],
      cards: Array.isArray(d.cards) ? d.cards : [],
    }))
  }

  private async loadSidecar(): Promise<void> {
    const raw = await this.readJson<{
      settings: AppSettings
      reviews: ReviewLogEntry[]
      progress: Record<string, ReviewState>
      notes?: Note[]
      deleted?: Record<string, string>
      resets?: Record<string, string>
    }>(this.sidecarPath)

    this.deleted = raw?.deleted ?? {}
    this.resets = raw?.resets ?? {}

    this.data.settings = { ...DEFAULT_SETTINGS, ...(raw?.settings ?? {}) }
    this.data.settings.provider = {
      ...DEFAULT_SETTINGS.provider,
      ...(raw?.settings?.provider ?? {}),
    }
    this.data.reviews = raw?.reviews ?? []
    this.data.progress = raw?.progress ?? {}

    // First run (or a state file from before notes existed) gets the welcome
    // note. Once the notes list is saved, it is never re-seeded, so a user who
    // deletes everything keeps an empty list.
    if (Array.isArray(raw?.notes)) {
      this.data.notes = raw.notes
    } else {
      this.data.notes = [welcomeNote(new Date().toISOString())]
      await this.flushSidecar()
    }
  }

  private async readJson<T>(path: string): Promise<T | null> {
    if (!existsSync(path)) return null
    try {
      const text = await readFile(path, 'utf8')
      return JSON.parse(text) as T
    } catch (err) {
      // Corrupt file: preserve it for forensics rather than silently nuking it.
      const backup = `${path}.corrupt-${Date.now()}`
      try {
        await rename(path, backup)
        console.error(`[store] ${path} was unreadable; moved to ${backup}`, err)
      } catch {
        /* ignore */
      }
      return null
    }
  }

  /** Write via temp file + rename so a crash can't truncate the real file. */
  private atomicWrite(path: string, data: Record<string, unknown>): Promise<void> {
    const tmp = `${path}.tmp-${process.pid}`
    const body = JSON.stringify({ version: DATA_VERSION, ...data }, null, 2)
    return mkdir(dirname(path), { recursive: true })
      .then(() => writeFile(tmp, body, 'utf8'))
      .then(() => rename(tmp, path))
  }

  /** Serialize writes so concurrent callers cannot interleave. */
  private enqueue(fn: () => Promise<void>): Promise<void> {
    this.writeQueue = this.writeQueue.then(fn, fn)
    return this.writeQueue
  }

  /* ------------------------------- Decks -------------------------------- */

  getDecks(): Deck[] {
    return this.data.decks
  }

  getDeck(deckId: string): Deck | null {
    return this.data.decks.find((d) => d.id === deckId) ?? null
  }

  async upsertDeck(deck: Deck): Promise<void> {
    const i = this.data.decks.findIndex((d) => d.id === deck.id)
    if (i >= 0) this.data.decks[i] = deck
    else this.data.decks.unshift(deck)
    await this.flushDecks()
  }

  async deleteDeck(deckId: string): Promise<void> {
    this.data.decks = this.data.decks.filter((d) => d.id !== deckId)
    for (const [cardId, state] of Object.entries(this.data.progress)) {
      if (state.deckId === deckId) delete this.data.progress[cardId]
    }
    this.data.reviews = this.data.reviews.filter((r) => r.deckId !== deckId)
    this.deleted[deckId] = new Date().toISOString()
    await this.flushAll()
  }

  private flushDecks(): Promise<void> {
    return this.enqueue(() => this.atomicWrite(this.decksPath, { decks: this.data.decks }))
  }

  /* ------------------------------ Settings ------------------------------ */

  getSettings(): AppSettings {
    const s = this.data.settings
    return { ...s, provider: { ...s.provider } }
  }

  async saveSettings(settings: AppSettings): Promise<AppSettings> {
    const provider = sealProvider(settings.provider, this.data.settings.provider)

    // Fallbacks are sealed the same way; an empty incoming key keeps the
    // value already on file for that provider.
    const previous = new Map(
      (this.data.settings.fallbacks ?? []).map((f) => [f.presetId, f] as const),
    )
    const fallbacks = (settings.fallbacks ?? []).map((f) =>
      sealProvider(f, previous.get(f.presetId)),
    )

    this.data.settings = { ...settings, provider, fallbacks }
    await this.flushSidecar()
    return this.getSettings()
  }

  /** Decrypt stored API keys using the OS keychain via safeStorage. */
  revealKey(presetId?: string): string {
    if (!presetId || presetId === this.data.settings.provider.presetId) {
      return decrypt(this.data.settings.provider.apiKey)
    }
    const match = (this.data.settings.fallbacks ?? []).find(
      (f) => f.presetId === presetId,
    )
    return match ? decrypt(match.apiKey) : ''
  }

  private flushSidecar(): Promise<void> {
    return this.enqueue(() => this.atomicWrite(this.sidecarPath, this.sidecarShape()))
  }

  private sidecarShape(): Record<string, unknown> {
    return {
      settings: this.data.settings,
      reviews: this.data.reviews,
      progress: this.data.progress,
      notes: this.data.notes,
      deleted: this.deleted,
      resets: this.resets,
    }
  }

  private flushAll(): Promise<void> {
    return this.enqueue(() =>
      Promise.all([
        this.atomicWrite(this.decksPath, { decks: this.data.decks }),
        this.atomicWrite(this.sidecarPath, this.sidecarShape()),
      ]).then(() => undefined),
    )
  }

  /**
   * Reset this device to a fresh account: wipe decks, notes, reviews, progress,
   * sync tombstones, and all settings (incl. AI provider keys), then write clean
   * files. Callers should back up first if they want recovery. Renderer-side
   * state (localStorage, PIN, first-run flag, custom scenarios) is cleared
   * separately by the renderer.
   */
  async reset(): Promise<void> {
    this.data = {
      decks: [],
      settings: cloneDefaults(),
      reviews: [],
      progress: {},
      notes: [welcomeNote(new Date().toISOString())],
    }
    this.deleted = {}
    this.resets = {}
    await this.flushAll()
  }

  /* ------------------------------ Reviews ------------------------------- */

  /** The part of the data that syncs with phones (no settings, no API keys). */
  getSyncPayload(): SyncPayload {
    return {
      decks: this.data.decks,
      reviews: this.data.reviews,
      progress: this.data.progress,
      notes: this.data.notes,
      deleted: this.deleted,
      resets: this.resets,
    }
  }

  /** Replace the synced part of the data with a merged result and save it. */
  async applySync(payload: SyncPayload): Promise<void> {
    this.data.decks = payload.decks
    this.data.reviews = payload.reviews
    this.data.progress = payload.progress
    this.data.notes = payload.notes
    this.deleted = payload.deleted ?? {}
    this.resets = payload.resets ?? {}
    await this.flushAll()
  }

  getReviews(): ReviewLogEntry[] {
    return this.data.reviews
  }

  getProgress(): Record<string, ReviewState> {
    return this.data.progress
  }

  /* ------------------------------- Notes -------------------------------- */

  getNotes(): Note[] {
    return [...this.data.notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  /** Create or update a note. A missing id means a new note. */
  async upsertNote(input: Omit<Note, 'createdAt' | 'updatedAt'> & { createdAt?: string }): Promise<Note> {
    const now = new Date().toISOString()
    const title = input.title.trim().slice(0, 200) || 'Untitled note'
    const body = input.body.slice(0, 200_000)
    const existing = this.data.notes.find((n) => n.id === input.id)
    const note: Note = existing
      ? { ...existing, title, body, updatedAt: now }
      : {
          id: input.id || randomUUID(),
          title,
          body,
          createdAt: input.createdAt ?? now,
          updatedAt: now,
        }
    this.data.notes = existing
      ? this.data.notes.map((n) => (n.id === note.id ? note : n))
      : [...this.data.notes, note]
    await this.flushSidecar()
    return note
  }

  async deleteNote(noteId: string): Promise<void> {
    this.data.notes = this.data.notes.filter((n) => n.id !== noteId)
    await this.flushSidecar()
  }

  async recordReview(
    cardId: string,
    deckId: string,
    correct: boolean,
    durationMs: number,
  ): Promise<ReviewState> {
    const prev: ReviewState = this.data.progress[cardId] ?? {
      cardId,
      deckId,
      reviews: 0,
      correct: 0,
      streak: 0,
      lastResult: null,
      lastReviewedAt: null,
    }

    const next: ReviewState = {
      ...prev,
      reviews: prev.reviews + 1,
      correct: prev.correct + (correct ? 1 : 0),
      streak: correct ? prev.streak + 1 : 0,
      lastResult: correct ? 'correct' : 'wrong',
      lastReviewedAt: new Date().toISOString(),
    }

    this.data.progress[cardId] = next
    this.data.reviews.push({
      cardId,
      deckId,
      at: next.lastReviewedAt as string,
      correct,
      durationMs: Math.max(0, Math.round(durationMs)),
    })

    // Keep the log bounded so the state file doesn't grow without limit.
    if (this.data.reviews.length > 20_000) {
      this.data.reviews = this.data.reviews.slice(-20_000)
    }

    await this.flushSidecar()
    return next
  }

  /** Start a deck's schedule again: every card back to new, history cleared. */
  async resetDeckProgress(deckId: string): Promise<void> {
    const at = new Date().toISOString()
    const deck = this.getDeck(deckId)
    if (deck) {
      deck.cards = deck.cards.map((c) => ({
        ...c,
        ease: 2.5,
        interval: 0,
        reps: 0,
        lapses: 0,
        due: at,
        lastReviewed: null,
      }))
    }
    for (const [cardId, state] of Object.entries(this.data.progress)) {
      if (state.deckId === deckId) delete this.data.progress[cardId]
    }
    this.data.reviews = this.data.reviews.filter((r) => r.deckId !== deckId)
    this.resets[deckId] = at
    await this.flushAll()
  }
}

/**
 * Encrypt an incoming provider config, preserving the stored key when the
 * renderer sends a blank one (it never receives the decrypted value).
 */
function sealProvider(incoming: ProviderConfig, previous?: ProviderConfig): ProviderConfig {
  const provider = { ...incoming }

  if (provider.apiKey) {
    provider.apiKey = encrypt(provider.apiKey)
  } else if (previous?.presetId === incoming.presetId) {
    provider.apiKey = previous.apiKey
  } else {
    provider.apiKey = ''
  }

  return provider
}

function encrypt(plain: string): string {
  if (!safeStorage.isEncryptionAvailable()) {
    // Linux without a keyring: at least keep it off disk in cleartext form.
    return `plain:${Buffer.from(plain, 'utf8').toString('base64')}`
  }
  const buf = safeStorage.encryptString(plain)
  return `enc:${buf.toString('base64')}`
}

/** Open a sealed key from settings (enc:/plain:) back to plaintext. */
export function decrypt(stored: string): string {
  if (stored.startsWith('plain:')) {
    return Buffer.from(stored.slice(6), 'base64').toString('utf8')
  }
  if (stored.startsWith('enc:')) {
    try {
      return safeStorage.decryptString(Buffer.from(stored.slice(4), 'base64'))
    } catch {
      return ''
    }
  }
  return stored
}

/**
 * Strip every stored API key before settings cross to the renderer.
 *
 * The renderer never needs a decrypted key — main handles all provider calls —
 * so all of them are blanked, not just the primary.
 */
export function redactSettings(s: AppSettings): AppSettings {
  return {
    ...s,
    provider: { ...s.provider, apiKey: '' },
    fallbacks: (s.fallbacks ?? []).map((f) => ({ ...f, apiKey: '' })),
  }
}

export async function removeFile(path: string): Promise<void> {
  if (existsSync(path)) await unlink(path).catch(() => undefined)
}

/** Deep copy of DEFAULT_SETTINGS so a reset never shares references. */
function cloneDefaults(): AppSettings {
  return {
    ...DEFAULT_SETTINGS,
    provider: { ...DEFAULT_SETTINGS.provider },
    fallbacks: (DEFAULT_SETTINGS.fallbacks ?? []).map((f) => ({ ...f })),
  }
}
