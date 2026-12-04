/** Types shared between the Electron main process and the renderer. */

export type CardType =
  | 'flashcard'
  | 'mcq'
  | 'truefalse'
  | 'shortanswer'
  | 'fillblank'

export interface Card {
  id: string
  deckId: string
  /** Unit number this question belongs to (matches Unit.number), when known. */
  unit?: number
  /** Difficulty tag. Missing on older cards; cardLevel() estimates it then. */
  difficulty?: 'easy' | 'medium' | 'hard'
  type: CardType
  /** Question / prompt / term side. */
  front: string
  /** Answer side. For MCQ this is the correct option text. */
  back: string
  /** MCQ only: the four options. */
  options?: string[]
  /** MCQ only: index into `options`. */
  correctIndex?: number
  /** Optional explanation shown after answering. */
  explanation?: string
  /** Worked solution shown after a wrong answer. Generated once, then saved here. */
  solution?: string
  /** Source page number in the PDF, for traceability. */
  sourcePage?: number

  // --- SM-2 spaced repetition state ---
  /** Ease factor, starts at 2.5. */
  ease: number
  /** Current interval in days. */
  interval: number
  /** Consecutive correct answers. */
  reps: number
  /** Number of times the card has been forgotten. */
  lapses: number
  /** ISO date when this card is next due. */
  due: string
  /** ISO date of last review, or null if never reviewed. */
  lastReviewed: string | null
}

/**
 * A detected unit (chapter/module/lesson) within a textbook, together with
 * the summary generated for it.
 */
export interface Unit {
  /** Heading exactly as written in the PDF. */
  name: string
  /** Number parsed out of the heading, when present: "Unit 3" -> 3. */
  number: number | null
  /** Word that introduced it: "unit", "chapter", "module"… */
  kind: string | null
  /** First page the unit appears on. */
  pageStart: number
  /** Last page the unit appears on. */
  pageEnd: number
  /** Prose summary, empty until generated. */
  summary: string
  /** Bullet takeaways, empty until generated. */
  keyPoints: string[]
  /** Cards produced for this unit. */
  cardCount: number
  /** For a sub-topic: the unit it belongs to, e.g. "Unit 2 Uniformly Accelerated Motion". */
  parent?: string
  /** For a sub-topic: its section key from the book, e.g. "2.3". */
  subtopicKey?: string
  /** Detailed study notes, in order. Each entry is one heading with its explanation. */
  details?: { heading: string; body: string }[]
}

export interface Deck {
  id: string
  title: string
  /** Grade the book is for (9–12), when the book is part of the curriculum. */
  grade?: number
  /** Subject name, e.g. "Physics", "Civics", when part of the curriculum. */
  subject?: string
  /** Absolute path of the original textbook PDF, when it is available to read. */
  sourcePath?: string
  /** Original PDF file name. */
  sourceFile: string
  /** ISO creation timestamp. */
  createdAt: string
  /** Units detected in the PDF, with summaries once generated. */
  units: Unit[]
  cards: Card[]
  /** How the deck was produced, for display in the UI. */
  generator: string
}

export type ProviderKind = 'ollama' | 'openai' | 'gemini' | 'anthropic' | 'opencode'

export interface ProviderConfig {
  kind: ProviderKind
  /**
   * Id of the chosen preset (see shared/presets.ts), or a custom string for a
   * hand-entered endpoint. Persisted so the UI can show it as selected.
   */
  presetId: string
  /** For ollama: http://localhost:11434. For openai: API base. For anthropic: API base. For gemini: leave empty. */
  baseUrl: string
  /** Model id, e.g. gemma3:4b, gpt-4o-mini, gemini-2.0-flash */
  model: string
  /** Encrypted with Electron safeStorage; never stored in plaintext. */
  apiKey: string
  temperature: number
}

/** Read-aloud voice packs (see src/main/speech.ts). */
export type VoicePack = 'us-female' | 'us-male' | 'uk-female' | 'uk-male' | 'calm' | 'fast'

export type UiStyle = 'clay' | 'glass' | 'neumorphic' | 'minimal' | 'brutal'

/** How the study-activity stat on the Progress page is drawn. */
export type ActivityStat = 'semicircle' | 'graph'

export interface AppSettings {
  /** Primary provider. */
  provider: ProviderConfig
  /**
   * Providers tried, in order, when the primary fails. Generation moves down
   * this list on quota/auth errors so a rate-limited key never blocks a run.
   */
  fallbacks: ProviderConfig[]
  theme: 'light' | 'dark' | 'system'
  /** Visual style of cards and surfaces. Missing means 'clay'. */
  style?: UiStyle
  /** Custom page background colour, e.g. "#ffffff". Empty or missing uses the style's own background. */
  backgroundColor?: string
  /** Read-aloud voice pack. Missing means 'us-female'. */
  voicePack?: VoicePack
  /** Study-activity stat style on Progress. Missing means 'semicircle'. */
  activityStat?: ActivityStat
  /** Cards to generate per chunk of textbook text. */
  cardsPerChunk: number
  /** Target characters per chunk sent to the model. */
  chunkSize: number
}

export interface ProviderSpeed {
  presetId: string
  label: string
  ok: boolean
  /** Milliseconds for one representative card-generation call. */
  ms: number
  /** Rough cards per minute at this rate. */
  cardsPerMinute: number
  message: string
}

export interface ReviewLogEntry {
  cardId: string
  deckId: string
  /** ISO timestamp. */
  at: string
  /** 0 = wrong, 1 = correct. */
  correct: boolean
  /** Milliseconds spent answering. */
  durationMs: number
}

/** Progress rows persisted per card. */
export interface ReviewState {
  cardId: string
  deckId: string
  reviews: number
  correct: number
  streak: number
  lastResult: 'correct' | 'wrong' | null
  lastReviewedAt: string | null
}

/** A free-form note the user keeps inside the app. */
export interface Note {
  id: string
  title: string
  body: string
  /** ISO timestamp. */
  createdAt: string
  /** ISO timestamp of the last edit. */
  updatedAt: string
}

export interface StoreShape {
  decks: Deck[]
  settings: AppSettings
  reviews: ReviewLogEntry[]
  progress: Record<string, ReviewState>
  notes: Note[]
}

export interface ParsedPdf {
  title: string
  pageCount: number
  /** Chunks of body text with page attribution. */
  chunks: TextChunk[]
  /** Chapter/section headings detected in the document. */
  chapters: string[]
  /** Pages that had no extractable text (likely scanned images). */
  imageOnlyPages: number[]
  /** True when most pages had no text layer. */
  likelyScanned: boolean
}

export interface TextChunk {
  index: number
  text: string
  /** First page the chunk appears on. */
  page: number
  /** Last page the chunk appears on; equal to `page` for short chunks. */
  pageEnd: number
  /** Detected chapter heading this chunk belongs to, if any. */
  chapter: string | null
}

export interface GenerateOptions {
  deckId: string
  /** Restrict generation to these chunk indexes. Empty = all. */
  chunkIndexes?: number[]
  /** Write a summary and key points for each unit. */
  summarize?: boolean
  /** Cancel the run. */
  signal?: AbortSignal
}

export interface GenerateProgress {
  deckId: string
  completed: number
  total: number
  cardsAdded: number
  status: 'running' | 'done' | 'error' | 'cancelled'
  message: string
  /** Which unit is currently being processed. */
  unitName?: string
}

export interface ExportFormat {
  format: 'apkg' | 'quizlet' | 'markdown' | 'pdf'
  deckId: string
}

/** The API surface exposed on `window.amex` by the preload bridge. */
export interface AmexApi {
  checkPracticeAnswer?(input: { card: { front: string; back: string; options?: string[]; explanation?: string }; answer: string }): Promise<{ ok: boolean; text: string }>
  generateTopicDeck?(opts: { topic: string; count: number; difficulty: 'easy' | 'medium' | 'hard' }): Promise<{ ok: boolean; text: string }>
  getDecks(): Promise<Deck[]>
  /** Bytes of the original textbook for a deck. Only the deck's own file is served. */
  readBook(deckId: string): Promise<Uint8Array>
  onDataChanged(cb: () => void): () => void
  getDeck(deckId: string): Promise<Deck | null>
  createDeck(input: { title: string; sourceFile: string; chapters: string[] }): Promise<Deck>
  deleteDeck(deckId: string): Promise<void>
  renameDeck(deckId: string, title: string): Promise<Deck | null>

  pickPdf(): Promise<string | null>
  parsePdf(path: string): Promise<ParsedPdf>

  generate(opts: GenerateOptions): Promise<{ added: number }>
  cancelGenerate(deckId: string): Promise<void>
  onGenerateProgress(cb: (p: GenerateProgress) => void): () => void

  reviewCard(cardId: string, correct: boolean, durationMs: number): Promise<Card | null>
  resetDeckProgress(deckId: string): Promise<void>

  getSettings(): Promise<AppSettings>
  saveSettings(s: AppSettings): Promise<AppSettings>
  listOllamaModels(baseUrl?: string): Promise<string[]>
  /** Gemini models this key can call, newest first. */
  listGeminiModels(): Promise<string[]>
  /** Time a real generation call against every configured provider. */
  benchmarkProviders(): Promise<ProviderSpeed[]>
  /** Reveal the stored API key for a specific provider. */
  revealProviderKey(presetId: string): Promise<string>
  testProvider(cfg: ProviderConfig): Promise<{ ok: boolean; message: string }>

  exportDeck(opts: ExportFormat): Promise<{ path: string | null; message: string }>

  getReviews(): Promise<ReviewLogEntry[]>
  getProgress(): Promise<Record<string, ReviewState>>
  revealKey(): Promise<string>

  getNotes(): Promise<Note[]>
  saveNote(note: Omit<Note, 'createdAt' | 'updatedAt'> & { createdAt?: string }): Promise<Note>
  deleteNote(noteId: string): Promise<void>

  /** Read text aloud with the system speech tool. Resolves when it finishes or is stopped. */
  speak(text: string, pack?: VoicePack): Promise<{ ok: boolean; message: string }>
  stopSpeech(): Promise<void>

  /** Worked solution for a question, generated by the AI provider on first request. */
  explainCard(cardId: string): Promise<{ ok: boolean; text: string }>
  /** Ask the configured AI provider a free-form question. */
  syncStartPairing?(role?: 'phone' | 'controller'): Promise<{ qr: string; code: string; expiresAt: number; addresses: string[] }>
  syncStatus?(): Promise<{ running: boolean; port: number; addresses: string[] }>
  syncDevices?(): Promise<{ id: string; name: string; role: 'phone' | 'controller'; createdAt: string; lastSync: string | null }[]>
  syncUnpair?(id: string): Promise<void>
  askQuestion(question: string): Promise<{ ok: boolean; text: string }>
  /** AI writes ONLY a custom scenario's description + formula (never its physics). */
  simDraft?(input: SimDraftInput): Promise<SimDraftResult>
  /** Reset this device to a fresh account: wipe app data, settings, sync. */
  resetApp?(): Promise<{ ok: boolean }>

  platform: string
}

/** Input for AI drafting of a custom scenario's description + formula. */
export interface SimDraftInput {
  title?: string
  /** Free-text scenario description the user has so far. */
  scenario?: string
  /** Current human-readable formula the user has, if any. */
  formula?: string
  /** State-variable keys/labels. */
  variables?: string[]
  /** Parameter keys/labels. */
  parameters?: string[]
  /** Current update expressions, e.g. "dx/dt = v". */
  equations?: string[]
}

/** AI result: only the two human-readable fields; never physics. */
export interface SimDraftResult {
  ok: boolean
  text?: string
  description?: string
  formula?: string
}
