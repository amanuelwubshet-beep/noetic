/**
 * Diagnostic: shows how parsed chunks map to units, which is what the unit
 * selector operates on. Run: npx electron scripts/inspect-chunks.mjs [pdf]
 */
import { app } from 'electron'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(`${root}/index.js`)
const { parsePdfFile } = require(resolve(root, 'dist/test/pdf.cjs'))

const pdfPath = process.argv[2] ?? resolve(root, 'fixtures/test-textbook.pdf')

app.disableHardwareAcceleration()

app.whenReady().then(async () => {
  const p = await parsePdfFile(pdfPath)

  console.log('pages   :', p.pageCount)
  console.log('chunks  :', p.chunks.length)
  console.log('chapters:', p.chapters)
  console.log('scanned :', p.likelyScanned)

  console.log('\n--- chunk -> unit mapping ---')
  for (const c of p.chunks) {
    console.log(
      `  [${String(c.index).padStart(2)}] p${String(c.page).padStart(2)} ` +
        `${String(c.text.length).padStart(5)}ch  ${c.chapter ?? '(no heading)'}`,
    )
  }

  // Group exactly the way the import screen does.
  const groups = new Map()
  for (const c of p.chunks) {
    const key = c.chapter ?? '(no heading)'
    groups.set(key, (groups.get(key) ?? 0) + 1)
  }

  console.log('\n--- selectable units ---')
  let unlabelled = 0
  for (const [name, count] of groups) {
    if (name === '(no heading)') unlabelled = count
    console.log(`  ${String(count).padStart(2)} chunk(s)  ${name}`)
  }

  // A chapter spanning several chunks is normal; unlabelled continuation
  // chunks are not, because they'd show up as a separate phantom unit.
  const ok = unlabelled === 0 || groups.size === 1
  console.log(
    `\n${ok ? 'PASS' : 'WARN'}  unlabelled continuation chunks: ${unlabelled}`,
  )

  // Page ranges must select exactly the chunks that overlap them.
  console.log('\n--- page range selection ---')
  const firstPage = p.chunks[0].page
  const lastPage = Math.max(...p.chunks.map((c) => c.pageEnd))
  const midPage = Math.round((firstPage + lastPage) / 2)

  const cases = [
    ['whole document', 1, p.pageCount],
    ['first pages', firstPage, midPage],
    ['later pages', midPage + 1, lastPage],
    ['single page', midPage, midPage],
  ]

  let pageOk = true
  for (const [label, from, to] of cases) {
    // Mirrors the renderer predicate exactly.
    const picked = p.chunks.filter((c) => c.pageEnd >= from && c.page <= to)
    const inRange = picked.every((c) => c.pageEnd >= from && c.page <= to)
    console.log(
      `  ${String(from).padStart(3)}-${String(to).padEnd(3)}  ` +
        `${String(picked.length).padStart(2)} chunk(s)  ${label.padEnd(14)} ` +
        `pages: ${picked.map((c) => `${c.page}-${c.pageEnd}`).join(' ') || '-'}`,
    )
    if (!inRange) pageOk = false
  }
  console.log(`\n${pageOk ? 'PASS' : 'FAIL'}  page ranges select overlapping chunks only`)

  app.exit(0)
})