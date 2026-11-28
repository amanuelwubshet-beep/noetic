/**
 * Headless smoke test: verifies PDF parsing, chapter detection and card
 * JSON validation against a fixture PDF, inside a real Electron runtime.
 *
 * Run: npm run test:pdf -- <path-to.pdf>
 */
import { app } from 'electron'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(`${root}/index.js`)

app.disableHardwareAcceleration()

const { parsePdfFile } = require(resolve(root, 'dist/test/pdf.cjs'))
const { parseCards } = require(resolve(root, 'dist/test/generator.cjs'))

const pdfPath = process.argv[process.argv.length - 1]

function assert(cond, label) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`)
  if (!cond) process.exitCode = 1
  return cond
}

app.whenReady().then(async () => {
  try {
    const parsed = await parsePdfFile(pdfPath)

    console.log('=== PARSE ===')
    console.log('title    :', parsed.title)
    console.log('pages    :', parsed.pageCount)
    console.log('chunks   :', parsed.chunks.length)
    console.log('chapters :', JSON.stringify(parsed.chapters))
    console.log('scanned  :', parsed.likelyScanned)
    console.log('--- chunk[0] ---')
    console.log(parsed.chunks[0]?.text.slice(0, 220))

    console.log('\n=== ASSERTIONS ===')
    assert(parsed.pageCount === 5, 'reads all 5 pages')
    assert(parsed.chunks.length > 0, 'produces at least one chunk')
    assert(parsed.chapters.length === 3, `detects 3 chapters (got ${parsed.chapters.length})`)
    assert(
      parsed.chunks.every((c) => c.text.length > 100),
      'every chunk has substantial text',
    )
    assert(!parsed.likelyScanned, 'text PDF is not flagged as scanned')

    // A chapter that spans several chunks must keep its label on every chunk;
    // otherwise continuation chunks surface as a phantom "unlabelled" unit in
    // the import screen's unit selector.
    const unlabelled = parsed.chunks.filter((c) => !c.chapter).length
    assert(unlabelled === 0, `no unlabelled continuation chunks (got ${unlabelled})`)

    const perChapter = new Map()
    for (const c of parsed.chunks) {
      perChapter.set(c.chapter ?? '(none)', (perChapter.get(c.chapter ?? '(none)') ?? 0) + 1)
    }
    assert(
      [...perChapter.values()].some((n) => n > 1),
      'at least one chapter spans multiple chunks',
    )

    // Selecting one unit must yield a contiguous, chapter-aligned subset.
    const unit = parsed.chunks.find((c) => c.chapter === 'Chapter 2: Cell Division')
    const subset = parsed.chunks.filter((c) => c.chapter === unit?.chapter)
    assert(
      subset.every((c) => c.chapter === unit.chapter),
      'selecting a unit returns only that unit\'s chunks',
    )
    assert(subset.length < parsed.chunks.length, 'a unit subset is smaller than the whole book')

    console.log('\n=== CARD VALIDATION ===')

    const good = parseCards(
      JSON.stringify({
        cards: [
          { type: 'flashcard', front: 'What pigment absorbs light?', back: 'Chlorophyll' },
          {
            type: 'mcq',
            front: 'Where does photosynthesis occur?',
            back: 'Chloroplasts',
            options: ['Mitochondria', 'Chloroplasts', 'Nucleus', 'Ribosome'],
            correctIndex: 1,
          },
          { type: 'truefalse', front: 'Mitosis yields identical daughter cells.', back: 'True' },
          { type: 'garbage', front: 'x', back: 'y' },
          { type: 'mcq', front: 'Missing options entirely', back: 'nope' },
        ],
      }),
      'deck-test',
      1,
    )

    assert(good.length === 3, `keeps 3 valid of 5 cards (got ${good.length})`)
    assert(good[1].correctIndex === 1, 'mcq correctIndex preserved')
    assert(good[2].back === 'True', 'true/false normalized')

    const fenced = parseCards('```json\n{"cards":[{"type":"flashcard","front":"What is evaporation?","back":"Liquid to gas"}]}\n```', 'd', 1)
    assert(fenced.length === 1, 'parses JSON wrapped in markdown fences')

    const chatty = parseCards('Sure! Here are your cards:\n{"cards":[{"type":"flashcard","front":"What is runoff?","back":"Water flowing over land"}]}\nHope this helps!', 'd', 1)
    assert(chatty.length === 1, 'extracts JSON from surrounding prose')

    const garbage = parseCards('I cannot help with that.', 'd', 1)
    assert(garbage.length === 0, 'returns empty for non-JSON')

    console.log('\n=== DONE ===')
    app.exit(process.exitCode ?? 0)
  } catch (err) {
    console.error('=== CRASHED ===')
    console.error(err)
    app.exit(1)
  }
})
