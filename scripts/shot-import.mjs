/**
 * Screenshots the import flow's unit selector, including a partial selection.
 * Run: npx electron scripts/shot-import.mjs
 */
import { app, BrowserWindow, ipcMain } from 'electron'
import { resolve, dirname } from 'node:path'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = process.env.SHOT_DIR ?? '/tmp/opencode'

app.disableHardwareAcceleration()

const now = Date.now()

// A realistic 8-unit textbook shape, including a front-matter chunk with no
// heading so the "loose sections" bucket is exercised.
const chapters = [
  'Chapter 1: Photosynthesis',
  'Chapter 2: Cell Division',
  'Chapter 3: The Water Cycle',
]

// Chapter 1 and 3 span two pages, mirroring real textbooks.
const chunks = [
  { index: 0, page: 1, pageEnd: 1, chapter: chapters[0], text: 'a '.repeat(2000) },
  { index: 1, page: 2, pageEnd: 2, chapter: chapters[0], text: 'b '.repeat(1200) },
  { index: 2, page: 3, pageEnd: 3, chapter: chapters[1], text: 'c '.repeat(2100) },
  { index: 3, page: 4, pageEnd: 4, chapter: chapters[2], text: 'd '.repeat(1800) },
  { index: 4, page: 5, pageEnd: 5, chapter: chapters[2], text: 'e '.repeat(1700) },
]

const parsed = {
  title: 'Biology for Grade 11',
  pageCount: 5,
  chunks,
  chapters,
  imageOnlyPages: [],
  likelyScanned: false,
}

app.whenReady().then(async () => {
  const settings = {
    provider: { kind: 'gemini', presetId: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com', model: 'gemini-3.5-flash', apiKey: '', temperature: 0.4 },
    theme: process.env.AMEX_THEME === 'dark' ? 'dark' : 'light',
    cardsPerChunk: 8,
    chunkSize: 6000,
  }

  const replies = {
    'decks:list': [],
    'progress:all': {},
    'reviews:list': [],
    'settings:get': settings,
    'settings:revealKey': '',
    'ollama:models': [],
    'gemini:models': ['gemini-3.5-flash'],
    'pdf:pick': '/home/amex/Documents/BiologyGrade11.pdf',
    'pdf:parse': parsed,
  }
  for (const [c, v] of Object.entries(replies)) ipcMain.handle(c, () => v)

  const win = new BrowserWindow({
    width: 1280, height: 960, show: false,
    webPreferences: {
      preload: resolve(root, 'dist/preload/preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false, offscreen: true,
    },
  })

  await win.loadURL(`file://${resolve(root, 'dist/renderer/index.html')}`)
  await new Promise((r) => setTimeout(r, 2000))

  const run = (fn) => win.webContents.executeJavaScript(fn)
  const shot = async (name) => {
    writeFileSync(resolve(outDir, name), (await win.webContents.capturePage()).toPNG())
    console.log('saved', name)
  }

  // Import tab, then choose the fixture PDF.
  await run(`[...document.querySelectorAll('nav button')].find(b => b.textContent.includes('Import PDF')).click()`)
  await new Promise((r) => setTimeout(r, 700))
  await run(`[...document.querySelectorAll('button')].find(b => b.textContent.includes('Drop a PDF')).click()`)
  await new Promise((r) => setTimeout(r, 1400))

  await shot('import-1-units.png')

  // Clear, then pick three specific units.
  await run(`
    const btns = [...document.querySelectorAll('button')]
    btns.find(b => b.textContent.trim() === 'Clear').click()
  `)
  await new Promise((r) => setTimeout(r, 500))

  const wanted = ['Cell Division', 'Water Cycle']
  await run(`
    const wanted = ${JSON.stringify(wanted)}
    for (const label of document.querySelectorAll('label')) {
      if (wanted.some(w => label.textContent.includes(w))) {
        label.querySelector('input').click()
      }
    }
  `)
  await new Promise((r) => setTimeout(r, 800))
  await shot('import-2-selected.png')

  // Open the page picker and narrow to a sub-range.
  await run(`
    [...document.querySelectorAll('button')]
      .find(b => b.textContent.includes('Choose a range')).click()
  `)
  await new Promise((r) => setTimeout(r, 400))

  await run(`
    const setVal = (sel, v) => {
      const el = document.querySelector(sel)
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(el, v)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }
    setVal('#page-from', '2')
    setVal('#page-to', '4')
  `)
  await new Promise((r) => setTimeout(r, 300))
  await run(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Apply').click()`)
  await new Promise((r) => setTimeout(r, 800))
  await shot('import-3-pages.png')

  const summary = await run(`(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Generate ~'))
    return b ? b.textContent.trim() : '(not found)'
  })()`)
  const pageHint = await run(`(() => {
    const p = [...document.querySelectorAll('p')].find(x => x.textContent.includes('fall inside'))
    return p ? p.textContent.trim() : '(none)'
  })()`)

  console.log('button   :', summary)
  console.log('page hint:', pageHint)

  app.exit(0)
})
