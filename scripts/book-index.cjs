/**
 * Splits a textbook into units and sub-topics, one folder per book.
 *
 * Usage: node scripts/book-index.cjs <pdf> <outDir>
 *
 * Works from the body text rather than the parser's chapter labels, because
 * running headers and table-of-contents pages confuse those labels. Table of
 * contents pages are recognised by how many heading lines they hold and are skipped.
 *
 * Heading forms recognised:
 *   Unit 3 / UNIT THREE / Unit 3: Title     -> unit
 *   3.2 Title, 3.2.1 Title                  -> sub-topic (3.2.1 is kept as its own key)
 */
const { resolve, basename } = require('node:path')
const fs = require('node:fs')
const { parsePdfFile } = require(resolve(__dirname, '../dist/test/pdf.cjs'))

const [, , pdf, outDir] = process.argv

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }
const UNIT_RE = /^unit\s+(\d{1,2}|[a-z]+)\b\s*[:.\-–—]?\s*(.*)$/i
const SUB_RE = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{1,2}))?\.?\s+([A-Za-z(“"][^]{1,120})$/

const unitNumber = (s) => (/^\d+$/.test(s) ? Number(s) : WORDS[s.toLowerCase()] ?? null)

/** Heading info for one line, or null. Page numbers at the end of a line are dropped. */
function headingOf(line) {
  const t = line.replace(/\s+/g, ' ').trim()
  if (t.length < 3 || t.length > 140) return null
  if (/\.{4,}|�/.test(t)) return null // table-of-contents leader dots or broken glyphs
  let m = t.match(UNIT_RE)
  if (m && unitNumber(m[1]) != null && unitNumber(m[1]) >= 1) {
    const title = m[2].replace(/\s+\d{1,3}$/, '').trim()
    return { kind: 'unit', number: unitNumber(m[1]), title }
  }
  m = t.match(SUB_RE)
  if (m) {
    const title = m[4].replace(/\s+\d{1,3}$/, '').trim()
    if (title.length < 3) return null
    const key = m[3] ? `${m[1]}.${m[2]}.${m[3]}` : `${m[1]}.${m[2]}`
    return { kind: 'sub', key, unit: Number(m[1]), title }
  }
  return null
}

;(async () => {
  const p = await parsePdfFile(pdf)
  const bookId = basename(pdf, '.pdf').replace(/[^a-z0-9]+/gi, '-').slice(0, 60)

  // Lines per page, in reading order.
  const pages = new Map()
  for (const c of p.chunks) {
    if (!pages.has(c.page)) pages.set(c.page, [])
    pages.get(c.page).push(...c.text.split(/\n/))
  }
  const pageNums = [...pages.keys()].sort((a, b) => a - b)

  // Table-of-contents / index pages: many heading lines on one page.
  const isToc = new Map()
  for (const pg of pageNums) {
    const hs = pages.get(pg).filter((l) => headingOf(l)).length
    isToc.set(pg, hs >= 6)
  }

  const units = new Map()
  const subs = new Map() // key -> { key, unit, title, pageStart, pageEnd, lines[] }
  let curUnit = null
  let curSub = null
  let pendingUnitTitle = null
  const lastMinor = new Map()

  for (const pg of pageNums) {
    if (isToc.get(pg)) continue
    for (const raw of pages.get(pg)) {
      const line = raw.replace(/\s+/g, ' ').trim()
      if (!line) continue
      if (pendingUnitTitle && /^[A-Z][A-Z \-–,&]{3,}$/.test(line)) {
        units.get(pendingUnitTitle.number).title = line.replace(/\s+\d{1,3}$/, '').trim()
        pendingUnitTitle = null
        continue
      }
      pendingUnitTitle = null
      const h = headingOf(line)
      if (h?.kind === 'unit') {
        curUnit = h.number
        if (!units.has(h.number)) units.set(h.number, { number: h.number, title: h.title })
        else if (!units.get(h.number).title && h.title) units.get(h.number).title = h.title
        if (!h.title) pendingUnitTitle = { number: h.number }
        curSub = null
        continue
      }
      if (h?.kind === 'sub') {
        // Numbers in the body text also look like sub-topics. Accept a heading only
        // when it continues the current unit in order, so stray numbers are ignored.
        const minor = Number(h.key.split('.')[1])
        const last = lastMinor.get(h.unit) ?? 0
        const sameOrNext = curUnit == null ? h.unit === 1 : h.unit === curUnit || h.unit === curUnit + 1
        const inOrder = h.unit > 0 && sameOrNext && minor > last && minor - last <= 4 && !h.key.endsWith('.0')
        if (subs.has(h.key)) {
          curSub = subs.get(h.key)
          curSub.pageEnd = pg
          curUnit = h.unit
          continue
        }
        if (!inOrder && !(h.key.split('.').length === 3 && subs.has(h.key.split('.').slice(0, 2).join('.')))) {
          if (curSub) {
            curSub.lines.push(`[p${pg}] ${line}`)
            curSub.pageEnd = pg
          }
          continue
        }
        if (!units.has(h.unit)) units.set(h.unit, { number: h.unit, title: '' })
        curUnit = h.unit
        lastMinor.set(h.unit, minor)
        subs.set(h.key, { key: h.key, unit: h.unit, title: h.title, pageStart: pg, pageEnd: pg, lines: [] })
        curSub = subs.get(h.key)
        continue
      }
      if (curSub) {
        curSub.lines.push(`[p${pg}] ${line}`)
        curSub.pageEnd = pg
      } else if (curUnit != null) {
        const key = `${curUnit}.0`
        if (!subs.has(key)) subs.set(key, { key, unit: curUnit, title: 'Introduction', pageStart: pg, pageEnd: pg, lines: [] })
        subs.get(key).lines.push(`[p${pg}] ${line}`)
        subs.get(key).pageEnd = pg
      }
    }
  }

  fs.mkdirSync(outDir, { recursive: true })
  const cmp = (a, b) => a.localeCompare(b, undefined, { numeric: true })
  const out = { bookId, source: basename(pdf), pages: p.pageCount, units: [] }
  for (const u of [...units.values()].sort((a, b) => a.number - b.number)) {
    const unit = { number: u.number, title: u.title || `Unit ${u.number}`, subtopics: [] }
    for (const s of [...subs.values()].filter((x) => x.unit === u.number).sort((a, b) => cmp(a.key, b.key))) {
      if (s.lines.length === 0) continue
      const text = s.lines.join('\n')
      fs.writeFileSync(`${outDir}/${s.key}.txt`, `# ${unit.title} / ${s.key} ${s.title}\n\n${text}`)
      unit.subtopics.push({ key: s.key, title: s.title || `Section ${s.key}`, pageStart: s.pageStart, pageEnd: s.pageEnd, chars: text.length })
    }
    if (unit.subtopics.length) out.units.push(unit)
  }
  fs.writeFileSync(`${outDir}/index.json`, JSON.stringify(out, null, 2))
  const n = out.units.reduce((k, u) => k + u.subtopics.length, 0)
  console.log(`${bookId}: ${out.units.length} units, ${n} sub-topics`)
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
