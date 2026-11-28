/**
 * Imports the curriculum books into the app as decks, one deck per book.
 *
 * Each book folder under curriculum/ holds:
 *   book.json        title, grade, subject, source file, units and sub-topics
 *   <key>.json       notes and questions for one sub-topic, e.g. 2.3.json
 *
 * Usage: npx electron scripts/import-curriculum.mjs [bookFolder ...]
 *        (no arguments imports every book folder). Close the app first.
 */
import { app } from 'electron'
import { createRequire } from 'node:module'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(`${root}/index.js`)
const { Store } = require(resolve(root, 'dist/test/store.cjs'))

app.disableHardwareAcceleration()
// Write to the same data folder as the packaged app (productName "Noetic"), not the default "Electron" one.
app.setName('Noetic')

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'))

function allBookFolders() {
  const out = []
  const base = join(root, 'curriculum')
  for (const grade of readdirSync(base)) {
    const g = join(base, grade)
    if (!statSync(g).isDirectory()) continue
    for (const book of readdirSync(g)) {
      const b = join(g, book)
      if (existsSync(join(b, 'book.json'))) out.push(b)
    }
  }
  return out
}

function buildDeck(folder) {
  const book = readJson(join(folder, 'book.json'))
  const deckId = `curriculum-grade${book.grade}-${book.slug}`
  const units = []
  const cards = []
  let number = 0
  const now = new Date().toISOString()
  const missing = []

  for (const unit of book.units) {
    for (const sub of unit.subtopics) {
      number += 1
      const file = join(folder, `${sub.key}.json`)
      const content = existsSync(file) ? readJson(file) : null
      if (!content) missing.push(sub.key)
      const questions = content?.questions ?? []
      units.push({
        name: `${sub.key} ${sub.title}`,
        number,
        kind: 'section',
        pageStart: sub.pageStart,
        pageEnd: sub.pageEnd,
        summary: content?.summary ?? '',
        keyPoints: content?.keyPoints ?? [],
        cardCount: questions.length,
        parent: unit.title,
        subtopicKey: sub.key,
        details: content?.details ?? [],
      })
      for (const q of questions) {
        cards.push({
          id: randomUUID(),
          deckId,
          unit: number,
          difficulty: q.difficulty,
          type: q.type,
          front: q.front,
          back: q.back,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          sourcePage: sub.pageStart,
          ease: 2.5,
          interval: 0,
          reps: 0,
          lapses: 0,
          due: now,
          lastReviewed: null,
        })
      }
    }
  }

  return {
    deck: {
      id: deckId,
      title: book.title,
      grade: book.grade,
      subject: book.subject,
      sourceFile: book.source,
      sourcePath: book.sourcePath,
      createdAt: now,
      units,
      cards,
      generator: 'curriculum',
    },
    missing,
  }
}

app.whenReady().then(async () => {
  const store = new Store()
  await store.init()

  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'))
  const folders = args.length ? args.map((a) => resolve(root, a)) : allBookFolders()

  for (const folder of folders) {
    const { deck, missing } = buildDeck(folder)
    await store.upsertDeck(deck)
    console.log(
      `${deck.title}: ${deck.units.length} sub-topics, ${deck.cards.length} questions` +
        (missing.length ? ` (no content yet: ${missing.length})` : ''),
    )
  }
  app.quit()
})
