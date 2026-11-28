/**
 * Verifies every export format writes a real, well-formed file.
 * Run: npx electron scripts/test-export.mjs
 */
import { app } from 'electron'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { statSync, readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(`${root}/index.js`)
const { exportDeck } = require(resolve(root, 'dist/test/exporter.cjs'))

app.disableHardwareAcceleration()

const dir = mkdtempSync(resolve(tmpdir(), 'amex-export-'))

const deck = {
  id: 'd1',
  title: 'Biology — Grade 10',
  sourceFile: '/tmp/bio.pdf',
  createdAt: new Date().toISOString(),
  chapters: ['Chapter 1: Photosynthesis'],
  generator: 'gemma3:4b',
  cards: [
    { id: 'a', deckId: 'd1', type: 'flashcard', front: 'What pigment absorbs light?', back: 'Chlorophyll', ease: 2.5, interval: 0, reps: 0, lapses: 0, due: new Date().toISOString(), lastReviewed: null, sourcePage: 3 },
    { id: 'b', deckId: 'd1', type: 'mcq', front: 'Where does photosynthesis occur?', back: 'Chloroplasts', options: ['Mitochondria', 'Chloroplasts', 'Nucleus', 'Ribosome'], correctIndex: 1, explanation: 'Contains chlorophyll.', ease: 2.5, interval: 0, reps: 0, lapses: 0, due: new Date().toISOString(), lastReviewed: null, sourcePage: 4 },
    { id: 'c', deckId: 'd1', type: 'truefalse', front: 'Mitosis yields identical cells.', back: 'True', ease: 2.5, interval: 0, reps: 0, lapses: 0, due: new Date().toISOString(), lastReviewed: null },
    { id: 'd', deckId: 'd1', type: 'shortanswer', front: 'Name the waste gas of respiration.', back: 'Carbon dioxide', ease: 2.5, interval: 0, reps: 0, lapses: 0, due: new Date().toISOString(), lastReviewed: null },
    { id: 'e', deckId: 'd1', type: 'fillblank', front: 'Plants convert light into ___ energy.', back: 'Plants convert light into chemical energy.', ease: 2.5, interval: 0, reps: 0, lapses: 0, due: new Date().toISOString(), lastReviewed: null },
  ],
}

let failed = false
const check = (cond, label) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`)
  if (!cond) failed = true
}

app.whenReady().then(async () => {
  for (const fmt of ['quizlet', 'markdown', 'pdf', 'apkg']) {
    const ext = fmt === 'pdf' ? 'html' : fmt
    const out = resolve(dir, `deck.${ext}`)
    try {
      await exportDeck(deck, fmt, out)
      const size = statSync(out).size
      check(size > 200, `${fmt}: wrote ${size} bytes`)

      const head = readFileSync(out).subarray(0, 4)
      if (fmt === 'apkg') {
        check(head[0] === 0x50 && head[1] === 0x4b, `${fmt}: valid zip signature`)
      } else if (fmt === 'quizlet') {
        const text = readFileSync(out, 'utf8')
        check(text.startsWith('Front,Back'), `${fmt}: has header row`)
        check(text.includes('Chloroplasts'), `${fmt}: contains card text`)
      } else if (fmt === 'markdown') {
        const text = readFileSync(out, 'utf8')
        check(text.includes('# Biology'), `${fmt}: has title`)
        check(text.includes('**✓**'), `${fmt}: marks correct MCQ option`)
      } else {
        const text = readFileSync(out, 'utf8')
        check(text.includes('<!doctype html>'), `${fmt}: valid HTML`)
        check(text.includes('class="correct"'), `${fmt}: highlights correct answer`)
      }
    } catch (err) {
      console.log(`FAIL  ${fmt}: ${err.message}`)
      failed = true
    }
  }

  console.log('\noutput dir:', dir)
  console.log(failed ? '=== FAILURES ===' : '=== ALL EXPORTS OK ===')
  app.exit(failed ? 1 : 0)
})
