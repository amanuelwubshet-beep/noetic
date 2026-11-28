/**
 * Screenshots the study card in its interactive states (question, revealed
 * answer, MCQ graded) plus dark mode, so the flip animation can be verified
 * without a human at the screen.
 *
 * Run: npx electron scripts/shot-study.mjs
 */
import { app, BrowserWindow, ipcMain } from 'electron'
import { resolve, dirname } from 'node:path'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = process.env.SHOT_DIR ?? '/tmp/opencode'

app.disableHardwareAcceleration()

const now = Date.now()
const cards = [
  {
    id: 'c0', deckId: 'demo', type: 'mcq',
    front: 'Which organelle carries out photosynthesis?',
    back: 'Chloroplast',
    options: ['Mitochondrion', 'Chloroplast', 'Ribosome', 'Nucleus'],
    correctIndex: 1,
    explanation: 'Chloroplasts contain chlorophyll, which absorbs light energy.',
    sourcePage: 12,
    ease: 2.5, interval: 0, reps: 0, lapses: 0,
    due: new Date(now - 3600000).toISOString(), lastReviewed: null,
  },
  {
    id: 'c1', deckId: 'demo', type: 'flashcard',
    front: 'What gas do plants absorb during photosynthesis?',
    back: 'Carbon dioxide (CO₂)',
    explanation: 'CO₂ is fixed into glucose in the Calvin cycle.',
    sourcePage: 14,
    ease: 2.5, interval: 0, reps: 0, lapses: 0,
    due: new Date(now - 3600000).toISOString(), lastReviewed: null,
  },
]

const deck = {
  id: 'demo', title: 'Biology — Grade 10',
  sourceFile: '/home/amex/Documents/biology-grade10.pdf',
  createdAt: new Date(now - 86400000).toISOString(),
  chapters: ['Chapter 1: Photosynthesis'], generator: 'gemma3:4b', cards,
}

function stub() {
  const replies = {
    'decks:list': [deck],
    'decks:get': deck,
    'progress:all': {},
    'reviews:list': [],
    'settings:get': {
      provider: { kind: 'ollama', baseUrl: 'http://localhost:11434', model: 'gemma3:4b', apiKey: '', temperature: 0.4 },
      theme: process.env.AMEX_THEME === 'dark' ? 'dark' : 'light',
      cardsPerChunk: 8, chunkSize: 6000,
    },
    'ollama:models': ['gemma3:4b'],
    'settings:revealKey': '',
    'review:card': null,
    'decks:rename': deck,
  }
  for (const [c, v] of Object.entries(replies)) ipcMain.handle(c, () => v)
}

app.whenReady().then(async () => {
  stub()

  const win = new BrowserWindow({
    width: 1280, height: 840, show: false,
    webPreferences: {
      preload: resolve(root, 'dist/preload/preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false, offscreen: true,
    },
  })

  await win.loadURL(`file://${resolve(root, 'dist/renderer/index.html')}`)
  await new Promise((r) => setTimeout(r, 2000))

  const run = (fn) => win.webContents.executeJavaScript(fn)
  const shot = async (name) => {
    const img = await win.webContents.capturePage()
    const p = resolve(outDir, name)
    writeFileSync(p, img.toPNG())
    console.log('saved', p)
  }

  // Navigate to Study and open the demo deck.
  await run(`
    [...document.querySelectorAll('nav button')]
      .find(b => b.textContent.trim().startsWith('Study')).click()
  `)
  await new Promise((r) => setTimeout(r, 900))
  await run(`
    [...document.querySelectorAll('button')]
      .find(b => b.textContent.includes('Biology')).click()
  `)
  await new Promise((r) => setTimeout(r, 1200))

  const suffix = process.env.AMEX_THEME === 'dark' ? '-dark' : ''
  await shot(`study-1-question${suffix}.png`)

  // MCQ: pick a wrong answer, then check. Match on option text, since the
  // letter sits in a nested span.
  await run(`
    [...document.querySelectorAll('button')]
      .find(b => b.textContent.includes('Mitochondrion')).click()
  `)
  await new Promise((r) => setTimeout(r, 400))
  await run(`
    [...document.querySelectorAll('button')]
      .find(b => b.textContent.includes('Check answer')).click()
  `)
  await new Promise((r) => setTimeout(r, 900))
  await shot(`study-2-graded${suffix}.png`)

  // Advance to the flashcard and reveal it.
  await run(`
    [...document.querySelectorAll('button')]
      .find(b => b.textContent.includes('Got it right')).click()
  `)
  await new Promise((r) => setTimeout(r, 1000))

  // Flashcard: the flip trigger is the card face itself, not a button.
  await run(`
    const hint = [...document.querySelectorAll('span')]
      .find(s => s.textContent.includes('Click or press Space'))
    if (hint) hint.closest('[class*="card-surface"]').parentElement.click()
  `)
  await new Promise((r) => setTimeout(r, 1300))
  await shot(`study-3-revealed${suffix}.png`)

  app.exit(0)
})
