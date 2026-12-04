import { readFile } from 'node:fs/promises'
/** Electron main process: windows, IPC, and the generation orchestrator. */
import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

import { Store, decrypt, redactSettings } from './store'
import { parsePdfFile } from './pdf'
import { listGeminiModels, listOllamaModels, benchmark, testProvider, chatWithFailover, cleanReply } from './llm'
import { generateForChunk, summarizeUnit } from './generator'
import { LlmError } from './llm'
import { exportDeck } from './exporter'
import { speak, stopSpeech, type VoicePack } from './speech'
import { explainCard } from './explain'
import { schedule } from '../shared/sm2'
import { parseUnitMarker } from '../shared/units'
import type {
  AppSettings,
  Card,
  Deck,
  GenerateOptions,
  GenerateProgress,
  ParsedPdf,
  ProviderConfig,
  SimDraftInput,
  TextChunk,
  Unit,
} from '../shared/types'

const DEV_URL = process.env.VITE_DEV_SERVER_URL ?? 'http://localhost:5273'
const isDev = process.env.NODE_ENV === 'development'

const store = new Store()
import { SyncServer } from './sync'
import { generateTopicDeck, checkAnswer } from './topicDeck'
const syncServer = new SyncServer(store, app.getPath('userData'), () => send('data:changed', null))
/** deckId -> abort controller, for cancelling in-flight generation. */
const running = new Map<string, AbortController>()

let mainWindow: BrowserWindow | null = null

/** Find a question by id across every deck. */
function findCard(cardId: string): { deck: Deck; card: Card } | null {
  for (const deck of store.getDecks()) {
    const card = deck.cards.find((c) => c.id === cardId)
    if (card) return { deck, card }
  }
  return null
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 620,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f7f8fc',
    title: 'Noetic',
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())

  if (isDev) {
    void mainWindow.loadURL(DEV_URL)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // External links open in the system browser, never in-app.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })
}

/* ------------------------------ Generation ------------------------------ */

async function runGeneration(opts: GenerateOptions): Promise<{ added: number }> {
  const { deckId, chunkIndexes, summarize } = opts
  const deck = store.getDeck(deckId)
  if (!deck) throw new Error('Deck not found')

  const parsed = await parsePdfFile(deck.sourceFile)
  const settings = store.getSettings()
  const allProviders = providerChain(settings)

  const chunks = chunkIndexes?.length
    ? parsed.chunks.filter((c) => chunkIndexes.includes(c.index))
    : parsed.chunks

  if (chunks.length === 0) {
    throw new Error(
      'No readable text found in this PDF. It may be a scanned image — OCR is not supported yet.',
    )
  }

  const controller = new AbortController()
  running.set(deckId, controller)

  const emit = (p: Omit<GenerateProgress, 'deckId'>) => {
    send('generate:progress', { deckId, ...p })
  }

  // Work unit by unit so summaries and cards stay aligned.
  const groups = groupChunksByUnit(chunks)

  // Each unit costs one summary call plus one card call per chunk.
  const totalSteps = groups.reduce(
    (n, g) => n + g.chunks.length + (summarize ? 1 : 0),
    0,
  )
  let step = 0

  emit({
    completed: 0,
    total: totalSteps,
    cardsAdded: 0,
    status: 'running',
    message: 'Starting…',
  })

  const added: Card[] = []
  const units: Unit[] = []
  let failures = 0
  /** Human-readable causes, so the UI can explain *why* nothing was produced. */
  const failureReasons = new Set<string>()

  // Providers are tried in order; chatWithFailover moves to the next one
  // whenever the current provider is throttled or out of quota.
  const cfgs = allProviders

  const unitsMeta = buildUnitMeta(groups)

  try {
    for (const group of groups) {
      if (controller.signal.aborted) break

      const meta = unitsMeta.find((u) => u.name === group.name)!
      const unitText = group.chunks.map((c) => c.text).join('\n\n')

      // --- summary ---
      if (summarize) {
        emit({
          completed: step,
          total: totalSteps,
          cardsAdded: added.length,
          status: 'running',
          message: `Summarising ${group.name}`,
          unitName: group.name,
        })

        try {
          const result = await summarizeUnit(cfgs, group.name, unitText, controller.signal)
          meta.summary = result.summary
          meta.keyPoints = result.keyPoints
        } catch (err) {
          if (controller.signal.aborted) break
          failures++
          failureReasons.add(describeError(err))
          console.error(`[generate] summary failed for ${group.name}:`, err)
          meta.summary = 'Summary could not be generated for this unit.'
        }
        step++
        emit({
          completed: step,
          total: totalSteps,
          cardsAdded: added.length,
          status: 'running',
          message: `Summarised ${group.name}`,
          unitName: group.name,
        })
      }

      // --- cards ---
      const produced: Card[] = []
      for (const chunk of group.chunks) {
        if (controller.signal.aborted) break

        emit({
          completed: step,
          total: totalSteps,
          cardsAdded: added.length,
          status: 'running',
          message: `Questions for ${group.name}`,
          unitName: group.name,
        })

        try {
          const result = await generateForChunk(
            cfgs,
            chunk,
            deckId,
            settings.cardsPerChunk,
            controller.signal,
          )
          produced.push(...result.cards)
          added.push(...result.cards)
        } catch (err) {
          if (controller.signal.aborted) break
          failures++
          failureReasons.add(describeError(err))
          console.error(`[generate] chunk ${chunk.index} failed:`, err)
        }
        step++
      }

      meta.cardCount = produced.length
      units.push(meta)
    }

    if (added.length > 0 || units.length > 0) {
      deck.cards.push(...added)
      deck.units = units
      await store.upsertDeck(deck)
    }

    const cancelled = controller.signal.aborted
    emit({
      completed: totalSteps,
      total: totalSteps,
      cardsAdded: added.length,
      status: cancelled ? 'cancelled' : 'done',
      message: cancelled
        ? `Cancelled — kept ${added.length} cards.`
        : failures > 0
          ? `Added ${added.length} cards. ${failures} step(s) failed.`
          : `Added ${added.length} cards across ${units.length} units.`,
    })

    // Nothing produced and the run was not cancelled: surface the real cause
    // rather than letting the UI guess. Also drop the placeholder deck so the
    // library isn't littered with empty entries from failed attempts.
    if (added.length === 0 && !controller.signal.aborted) {
      await store.deleteDeck(deckId)
      const reasons = [...failureReasons]
      throw new Error(
        reasons.length > 0
          ? reasons.join('; ')
          : 'No cards could be generated. Check that your model is pulled and try a smaller batch, or switch providers in Settings.',
      )
    }

    return { added: added.length }
  } finally {
    running.delete(deckId)
  }
}

/**
 * Turn an internal error into something a student can act on.
 *
 * The distinction that matters is billing/credentials versus everything else:
 * a quota or auth problem is fixed in Settings, not by retrying.
 */
function describeError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  const hint = err instanceof LlmError ? err.hint : undefined

  if (/quota|billing|insufficient|credit|age confirmation|deprecated/i.test(message)) {
    return `${message}. Add a provider with credit, or wait for the quota to reset.`
  }
  if (/authentication|API key/i.test(message)) {
    return `${message}. Check the API key in Settings.`
  }
  if (/busy|rate limit|429|503/i.test(message)) {
    return `${message}. The provider is throttling — try again shortly.`
  }
  if (/valid cards|valid JSON/i.test(message)) {
    return 'The model returned unusable JSON three times. Try a smaller section size.'
  }
  return hint ? `${message} (${hint})` : message
}

interface UnitGroup {
  name: string
  chunks: TextChunk[]
}

/**
 * Group chunks under their unit, preserving document order.
 *
 * Continuation chunks that carry no heading inherit the unit above them, so a
 * unit's material is never split across two groups.
 */
function groupChunksByUnit(chunks: TextChunk[]): UnitGroup[] {
  const groups: UnitGroup[] = []
  let current: UnitGroup | null = null

  for (const chunk of chunks) {
    const name = chunk.chapter ?? NO_UNIT
    if (!current || current.name !== name) {
      current = { name, chunks: [] }
      groups.push(current)
    }
    current.chunks.push(chunk)
  }

  // A leading unlabelled group is real content (front matter), so keep it,
  // but only if it actually has text.
  return groups.filter((g) => g.chunks.length > 0)
}

/** Bucket for chunks that sit before the first unit heading. */
const NO_UNIT = 'no-heading'

function buildUnitMeta(groups: UnitGroup[]): Unit[] {
  return groups.map((g) => {
    const marker = parseUnitMarker(g.name)
    const pages = g.chunks.map((c) => c.page)
    const loose = g.name === NO_UNIT

    return {
      name: g.name,
      number: marker.number,
      kind: marker.kind,
      pageStart: Math.min(...pages),
      pageEnd: Math.max(...pages),
      summary: loose ? '' : '',
      keyPoints: [],
      cardCount: 0,
    }
  })
}

/**
 * Ordered list of providers to try, each with its real API key attached.
 *
 * Primary first, then configured fallbacks that have an endpoint and model.
 * Duplicates are dropped so the same key is never tried twice.
 */
function providerChain(settings: AppSettings): ProviderConfig[] {
  const candidates = [settings.provider, ...(settings.fallbacks ?? [])]

  const seen = new Set<string>()
  const out: ProviderConfig[] = []

  for (const c of candidates) {
    if (!c?.model || !c?.baseUrl) continue
    const id = c.presetId || `${c.kind}:${c.baseUrl}`
    if (seen.has(id)) continue
    seen.add(id)
    // Stored keys are sealed; open this entry's own key rather than sending ciphertext.
    out.push({ ...c, apiKey: decrypt(c.apiKey) })
  }

  return out
}

function send(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload)
  }
}

/* --------------------------------- IPC ---------------------------------- */

function registerIpc(): void {
  ipcMain.handle('decks:list', () => store.getDecks())

  // Serves the original textbook of one deck. The path comes from the saved deck,
  // never from the renderer, so the renderer cannot read arbitrary files.
  ipcMain.handle('book:read', async (_e, deckId: string) => {
    const deck = store.getDeck(deckId)
    if (!deck?.sourcePath) throw new Error('The original book is not linked to this deck.')
    const bytes = await readFile(deck.sourcePath)
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  })

  ipcMain.handle(
    'decks:create',
    async (_e, input: { title: string; sourceFile: string; chapters: string[] }) => {
      const deck: Deck = {
        id: randomUUID(),
        title: input.title,
        sourceFile: input.sourceFile,
        createdAt: new Date().toISOString(),
        units: [],
        cards: [],
        generator: store.getSettings().provider.model || 'unknown',
      }
      await store.upsertDeck(deck)
      return deck
    },
  )

  ipcMain.handle('decks:get', (_e, deckId: string) => store.getDeck(deckId))
  ipcMain.handle('decks:delete', async (_e, deckId: string) => {
    running.get(deckId)?.abort()
    await store.deleteDeck(deckId)
  })
  ipcMain.handle('decks:rename', async (_e, deckId: string, title: string) => {
    const deck = store.getDeck(deckId)
    if (!deck) throw new Error('Deck not found')
    deck.title = title.trim() || deck.title
    await store.upsertDeck(deck)
    return deck
  })

  ipcMain.handle('pdf:pick', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      title: 'Choose a textbook PDF',
      properties: ['openFile'],
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  ipcMain.handle('pdf:parse', async (_e, path: string): Promise<ParsedPdf> => {
    return parsePdfFile(path)
  })

  ipcMain.handle('generate:start', async (_e, opts: GenerateOptions) => {
    // Guard against concurrent runs on the same deck.
    running.get(opts.deckId)?.abort()
    return runGeneration(opts)
  })

  ipcMain.handle('generate:cancel', (_e, deckId: string) => {
    running.get(deckId)?.abort()
  })

  ipcMain.handle('settings:get', () => redactSettings(store.getSettings()))
  ipcMain.handle('settings:save', async (_e, settings: AppSettings) => {
    return redactSettings(await store.saveSettings(settings))
  })
  ipcMain.handle('settings:revealKey', (_e, presetId?: string) =>
    store.revealKey(presetId),
  )
  ipcMain.handle(
    'topic:generate',
    async (_e, opts: { topic: string; count: number; difficulty: 'easy' | 'medium' | 'hard' }) => {
      const topic = String(opts?.topic ?? '').trim().slice(0, 300)
      if (!topic) return { ok: false, text: 'Write the topic or question type first.' }
      const count = Math.min(30, Math.max(1, Math.round(Number(opts?.count) || 10)))
      const difficulty = ['easy', 'medium', 'hard'].includes(opts?.difficulty) ? opts.difficulty : 'medium'
      const chain = providerChain(store.getSettings())
      if (chain.length === 0) {
        return { ok: false, text: 'Pick an AI provider and add its key in Settings first.' }
      }
      try {
        const deck = await generateTopicDeck(chain, { topic, count, difficulty })
        await store.upsertDeck(deck)
        return { ok: true, text: `Created "${deck.title}" with ${deck.cards.length} questions.` }
      } catch (err) {
        return { ok: false, text: err instanceof Error ? err.message : String(err) }
      }
    },
  )
  ipcMain.handle(
    'practice:check',
    async (_e, input: { card: { front: string; back: string; options?: string[]; explanation?: string }; answer: string }) => {
      const answer = String(input?.answer ?? '').trim().slice(0, 1000)
      if (!answer) return { ok: false, text: 'Write your answer first.' }
      const chain = providerChain(store.getSettings())
      if (chain.length === 0) return { ok: false, text: 'Pick an AI provider and add its key in Settings first.' }
      try {
        const result = await checkAnswer(chain, input.card, answer)
        return { ok: true, text: JSON.stringify(result) }
      } catch (err) {
        return { ok: false, text: err instanceof Error ? err.message : String(err) }
      }
    },
  )
  ipcMain.handle('sync:start-pairing', (_e, role?: 'phone' | 'controller') =>
    syncServer.startPairing(role === 'controller' ? 'controller' : 'phone'),
  )
  ipcMain.handle('sync:status', () => syncServer.status())
  ipcMain.handle('sync:devices', () => syncServer.listDevices())
  ipcMain.handle('sync:unpair', (_e, id: string) => syncServer.unpair(id))

  // Reset this device to a fresh account: wipe app data + settings + sync pairings.
  // Caller (renderer) clears localStorage, then reloads. Not exposed without explicit user action.
  ipcMain.handle('app:reset', async () => {
    await store.reset()
    await syncServer.resetDevices()
    send('data:changed', null)
    return { ok: true }
  })

  ipcMain.handle('llm:benchmark', async () => {
    const chain = providerChain(store.getSettings())
    return benchmark(chain)
  })
  ipcMain.handle('ollama:models', async (_e, baseUrl?: string) => {
    return listOllamaModels(baseUrl ?? store.getSettings().provider.baseUrl)
  })
  ipcMain.handle('gemini:models', async () => {
    return listGeminiModels(store.revealKey())
  })
  ipcMain.handle('llm:test', async (_e, cfg: ProviderConfig) => {
    // Fill in the real key from storage; the renderer never holds it.
    const withKey: ProviderConfig = { ...cfg, apiKey: store.revealKey(cfg.presetId) }
    return testProvider(withKey)
  })

  ipcMain.handle('review:card', async (_e, cardId: string, correct: boolean, durationMs: number) => {
    for (const deck of store.getDecks()) {
      const card = deck.cards.find((c) => c.id === cardId)
      if (!card) continue
      schedule(card, correct)
      await store.upsertDeck(deck)
      await store.recordReview(cardId, deck.id, correct, durationMs)
      return card
    }
    return null
  })

  ipcMain.handle('review:reset', async (_e, deckId: string) => {
    if (!store.getDeck(deckId)) return
    await store.resetDeckProgress(deckId)
  })

  ipcMain.handle('reviews:list', () => store.getReviews())
  ipcMain.handle('progress:all', () => store.getProgress())

  ipcMain.handle('notes:list', () => store.getNotes())
  ipcMain.handle(
    'notes:save',
    (_e, input: { id: string; title: string; body: string; createdAt?: string }) =>
      store.upsertNote(input),
  )
  ipcMain.handle('notes:delete', (_e, noteId: string) => store.deleteNote(noteId))

  ipcMain.handle('speech:speak', (_e, text: string, pack?: string) =>
    speak(String(text ?? '').slice(0, 200_000), (pack as VoicePack) ?? 'us-female'),
  )
  ipcMain.handle('speech:stop', () => stopSpeech())

  // AI drafts ONLY a custom scenario's human-readable description + formula.
  // It never writes, changes, or validates the physics/equations.
  ipcMain.handle('sim:draft', async (_e, input: SimDraftInput) => {
    const chain = providerChain(store.getSettings())
    if (chain.length === 0) {
      return { ok: false, text: 'Pick an AI provider and add its key in Settings to use AI writing.' }
    }
    const data = input ?? {}
    const contextLines = [
      data.title ? `Title: ${data.title}` : '',
      data.scenario ? `Scenario so far: ${data.scenario}` : '',
      data.formula ? `Formula so far: ${data.formula}` : '',
      data.variables?.length ? `State variables: ${data.variables.join(', ')}` : '',
      data.parameters?.length ? `Parameters: ${data.parameters.join(', ')}` : '',
      data.equations?.length ? `Update equations: ${data.equations.join('; ')}` : '',
    ].filter(Boolean)
    const system = [
      'You help a student write the human-readable parts of a custom physics simulation.',
      'You must NOT invent, change, or output any physics, variables, parameters, numbers, or update equations, and you must NOT claim a simulation will run.',
      'Use ONLY the supplied information; if something is missing, keep output minimal and do not fabricate.',
      'Output ONLY JSON, no markdown fences, no commentary, with exactly these keys:',
      '{"description": string, "formula": string}.',
      'description: 1-3 concise plain sentences describing what the simulation shows and any key relationship.',
      'formula: a compact plain-text reference formula (no LaTeX, no code) summarizing the model, e.g. "dx/dt = v; dv/dt = -k*x/m". If a formula is given, refine its wording/formatting without changing its meaning. If insufficient info, return "".',
    ].join(' ')
    try {
      const reply = await chatWithFailover(chain, [
        { role: 'system', content: system },
        { role: 'user', content: contextLines.length ? contextLines.join('\n') : 'No details provided; produce minimal, non-fabricated text.' },
      ])
      const draft = parseSimDraft(reply.text)
      if (!draft) return { ok: false, text: 'The AI reply could not be read. Try again.' }
      return { ok: true, description: draft.description, formula: draft.formula }
    } catch (err) {
      return { ok: false, text: err instanceof Error ? err.message : 'AI writing failed.' }
    }
  })

  ipcMain.handle('ask:question', async (_e, question: string) => {
    const text = (question ?? '').trim()
    if (!text) return { ok: false, text: 'Type a question first.' }
    const chain = providerChain(store.getSettings())
    if (chain.length === 0) {
      return { ok: false, text: 'Pick an AI provider and add its key in Settings to ask questions.' }
    }
    try {
      const reply = await chatWithFailover(chain, [
        {
          role: 'system',
          content:
            'You are a patient study tutor for high-school and university students. Answer clearly and briefly, with a short example when it helps.',
        },
        { role: 'user', content: text },
      ])
      return { ok: true, text: cleanReply(reply.text) }
    } catch (err) {
      return { ok: false, text: err instanceof Error ? err.message : 'The question could not be answered.' }
    }
  })

  ipcMain.handle('explain:card', async (_e, cardId: string) => {
    const found = findCard(cardId)
    if (!found) return { ok: false, text: 'This question could not be found.' }
    const { deck, card } = found

    // Already solved once: show the saved solution.
    if (card.solution) return { ok: true, text: card.solution }

    const chain = providerChain(store.getSettings())
    if (chain.length === 0) {
      return {
        ok: false,
        text: 'Pick an AI provider and add its key in Settings to get worked solutions.',
      }
    }
    try {
      const text = await explainCard(chain, deck.title, card)
      card.solution = text
      await store.upsertDeck(deck)
      return { ok: true, text }
    } catch (err) {
      return {
        ok: false,
        text: err instanceof Error ? err.message : 'The solution could not be created.',
      }
    }
  })

  ipcMain.handle(
    'export:deck',
    async (_e, deckId: string, format: string) => {
      const deck = store.getDeck(deckId)
      if (!deck) return { path: null, message: 'Deck not found.' }

      const ext = format === 'pdf' ? 'html' : format
      const filters =
        format === 'quizlet'
          ? [{ name: 'CSV', extensions: ['csv'] }]
          : format === 'apkg'
            ? [{ name: 'Anki Deck', extensions: ['apkg'] }]
            : format === 'pdf'
              ? [{ name: 'HTML', extensions: ['html'] }]
              : [{ name: 'Markdown', extensions: ['md'] }]

      const result = await dialog.showSaveDialog(mainWindow!, {
        title: `Export ${deck.title}`,
        defaultPath: `${deck.title.replace(/[^\w\s-]/g, '').trim() || 'deck'}.${ext}`,
        filters,
      })
      if (result.canceled || !result.filePath) {
        return { path: null, message: 'Export cancelled.' }
      }

      try {
        await exportDeck(deck, format, result.filePath)
        return { path: result.filePath, message: 'Export complete.' }
      } catch (err) {
        return {
          path: null,
          message: err instanceof Error ? err.message : 'Export failed.',
        }
      }
    },
  )
}

/* ------------------------------- Bootstrap ------------------------------- */

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  void app.whenReady().then(async () => {
    await store.init()
    await syncServer.init()
    syncServer.start()
    registerIpc()
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}

/** Extract {"description","formula"} from a model reply; null if unreadable. */
function parseSimDraft(raw: string): { description: string; formula: string } | null {
  const match = raw.match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    const obj = JSON.parse(match[0]) as Record<string, unknown>
    const description = typeof obj.description === 'string' ? obj.description.trim() : ''
    const formula = typeof obj.formula === 'string' ? obj.formula.trim() : ''
    if (description === '' && formula === '') return null
    return { description, formula }
  } catch {
    return null
  }
}
