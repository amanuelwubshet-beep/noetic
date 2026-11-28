/**
 * Renders the production UI offscreen and writes a PNG, so the visual result
 * can be inspected without a human at the screen.
 *
 * Run: npm run shot -- [outfile.png]
 */
import { app, BrowserWindow } from 'electron'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(process.argv[process.argv.length - 1] ?? `${root}/screenshot.png`)

app.disableHardwareAcceleration()
app.commandLine.appendSwitch('force-device-scale-factor', '1')

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    show: false,
    webPreferences: {
      preload: resolve(root, 'dist/preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      offscreen: true,
    },
  })

  // Answer the API calls the renderer makes on boot so it reaches a real view
  // instead of hanging on its loading state.
  const deck = {
    id: 'demo',
    title: 'Biology — Grade 10',
    sourceFile: '/home/amex/Documents/biology-grade10.pdf',
    createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    chapters: ['Chapter 1: Photosynthesis', 'Chapter 2: Cell Division', 'Chapter 3: The Water Cycle'],
    generator: 'gemma3:4b',
    cards: Array.from({ length: 24 }, (_, i) => ({
      id: `c${i}`,
      deckId: 'demo',
      type: ['flashcard', 'mcq', 'truefalse', 'shortanswer', 'fillblank'][i % 5],
      front: 'What is the primary function of the chloroplast?',
      back: 'Capturing light energy to convert carbon dioxide and water into glucose.',
      options: ['Cell respiration', 'Photosynthesis', 'Transpiration', 'Osmosis'],
      correctIndex: 1,
      explanation: 'Chloroplasts contain chlorophyll, the pigment that absorbs light.',
      sourcePage: 12,
      ease: 2.5,
      interval: i % 4 === 0 ? 0 : 6,
      reps: i % 4,
      lapses: i % 3 === 0 ? 1 : 0,
      due: new Date(Date.now() + (i % 4 === 0 ? -3600000 : 86400000 * 3)).toISOString(),
      lastReviewed: new Date(Date.now() - 3600000).toISOString(),
    })),
  }

  const progress = Object.fromEntries(
    deck.cards.map((c, i) => [
      c.id,
      {
        cardId: c.id,
        deckId: 'demo',
        reviews: 1 + (i % 5),
        correct: i % 3 === 0 ? 0 : 1 + (i % 4),
        streak: i % 2,
        lastResult: i % 3 === 0 ? 'wrong' : 'correct',
        lastReviewedAt: new Date(Date.now() - 3600000).toISOString(),
      },
    ]),
  )

  const settings = {
    provider: { kind: 'ollama', baseUrl: 'http://localhost:11434', model: 'gemma3:4b', apiKey: '', temperature: 0.4 },
    theme: process.env.AMEX_THEME === 'dark' ? 'dark' : 'light',
    cardsPerChunk: 8,
    chunkSize: 6000,
  }

  const replies = {
    'decks:list': [deck],
    'decks:get': deck,
    'progress:all': progress,
    'reviews:list': Array.from({ length: 120 }, (_, i) => ({
      cardId: `c${i % 24}`,
      deckId: 'demo',
      at: new Date(Date.now() - i * 3600000 * 5).toISOString(),
      correct: i % 4 !== 0,
      durationMs: 2400,
    })),
    'settings:get': settings,
    'ollama:models': ['gemma3:4b', 'llama3.1:8b', 'qwen2.5:7b'],
    'settings:revealKey': '',
  }

  const { ipcMain } = await import('electron')
  for (const [channel, value] of Object.entries(replies)) {
    ipcMain.handle(channel, () => value)
  }

  const url = `file://${resolve(root, 'dist/renderer/index.html')}`
  await win.loadURL(url)
  await new Promise((r) => setTimeout(r, 2200))

  const route = process.env.AMEX_ROUTE ?? 'library'
  if (route !== 'library') {
    // Click the sidebar entry for the requested route.
    await win.webContents.executeJavaScript(`
      (() => {
        const labels = { study: 'Study', progress: 'Progress', settings: 'Settings', import: 'Import PDF' }
        const target = labels[${JSON.stringify(route)}]
        const btn = [...document.querySelectorAll('nav button')]
          .find(b => b.textContent.trim().startsWith(target))
        if (btn) btn.click()
      })()
    `)
    await new Promise((r) => setTimeout(r, 1800))
  }

  const image = await win.webContents.capturePage()
  await import('node:fs').then((fs) => fs.writeFileSync(out, image.toPNG()))

  const title = await win.webContents.executeJavaScript('document.title')
  const nodes = await win.webContents.executeJavaScript('document.getElementById("root").childElementCount')
  const text = await win.webContents.executeJavaScript('document.body.innerText.slice(0, 160)')

  console.log('title :', title)
  console.log('root  :', nodes, 'child node(s)')
  console.log('text  :', JSON.stringify(text))
  console.log('saved :', out)
  app.exit(0)
})
