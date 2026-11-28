/**
 * PDF text extraction and chapter-aware chunking.
 *
 * Uses pdfjs-dist's legacy build so it runs under Electron's main process
 * without a DOM or a real worker thread.
 */
import { readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { ParsedPdf, TextChunk } from '../shared/types'

/**
 * Directory holding the standard 14 PDF fonts, copied next to the bundle by
 * the build. pdfjs wants a path *without* a trailing slash, ending in `/`.
 */
function standardFontsPath(): string | undefined {
  const candidates = [
    join(__dirname, 'standard_fonts'),
    join(process.resourcesPath ?? '', 'app.asar.unpacked/dist/main/standard_fonts'),
  ]
  const found = candidates.find((d) => existsSync(d))
  return found ? `${found}/` : undefined
}

/**
 * pdfjs-dist ships a Node-compatible entry in `legacy`. It is loaded lazily
 * because the main process bundle is CJS, where top-level await is illegal.
 * In Electron's main process pdfjs transparently falls back to a fake worker,
 * so GlobalWorkerOptions.workerSrc is left alone.
 */
let pdfjsPromise: Promise<any> | null = null
function loadPdfjs(): Promise<any> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs')
  }
  return pdfjsPromise
}

/** A page yielding fewer than this many characters counts as having no text layer. */
const MIN_CHARS_PER_PAGE = 24

/**
 * Heading patterns for academic textbooks.
 * Order matters: the most specific patterns are tried first.
 */
const HEADING_PATTERNS: RegExp[] = [
  // "Chapter 4: Photosynthesis" / "UNIT II - The Cell" / "Lesson 3. Enzymes"
  /^(?:chapter|unit|lesson|section|module|part|topic|appendix)\s+(\d+|[ivxlcdm]+)\b\s*[:.\-–—]?\s*(.{2,90})$/i,
  // "Chapter 4" on its own line
  /^(?:chapter|unit|lesson|section|module|part|topic)\s+(\d+|[ivxlcdm]+)\b\s*[:.\-–—]?$/i,
  // "4.2 Cell Division" / "3 Photosynthesis"
  /^\d+(?:\.\d+){0,2}\.?\s+([A-Z][^.!?]{2,90})$/,
  // "INTRODUCTION", "CELL STRUCTURE AND FUNCTION" (all caps)
  /^[A-Z][A-Z0-9\s&,'()\-/]{4,70}$/,
]

function isHeading(line: string, running = new Set<string>()): boolean {
  const trimmed = line.trim()
  if (trimmed.length === 0 || trimmed.length > 95) return false

  // Running headers and footers repeat verbatim across pages.
  if (running.has(trimmed)) return false

  for (const re of HEADING_PATTERNS) {
    if (!re.test(trimmed)) continue

    // Reject ordinary sentences that merely begin with a capital letter.
    if (/[.!?]$/.test(trimmed) && trimmed.split(/\s+/).length > 12) return false

    const words = trimmed.split(/\s+/).filter(Boolean)
    // A heading needs at least two words, so a bare "Unit 1." or "42." is
    // rejected — those are page furniture, not section titles.
    if (words.length < 2) return false

    // "Unit 1" alone is acceptable; "Unit 1." with a dangling period and
    // nothing after it is not.
    if (words.length === 2 && /[.:;,]$/.test(words[1])) return false

    return true
  }
  return false
}

/**
 * Find running headers and footers: lines that sit in the top or bottom band
 * of several pages and repeat.
 *
 * Real textbooks print "Unit 1: Photosynthesis" or a bare page number at the
 * top of every page. Without this, those get mistaken for section headings and
 * flood the unit list with duplicates.
 */
function findRunningLines(pageLines: string[][]): Set<string> {
  const counts = new Map<string, number>()
  // Only the outermost lines are header/footer furniture.
  const REPEAT_THRESHOLD = 3

  for (const lines of pageLines) {
    const candidates = new Set<string>()
    for (const line of [lines[0], lines[1], lines[lines.length - 1], lines[lines.length - 2]]) {
      const t = line?.trim()
      // Ignore anything long enough to be real content.
      if (t && t.length <= 70) candidates.add(t)
    }
    for (const c of candidates) counts.set(c, (counts.get(c) ?? 0) + 1)
  }

  const running = new Set<string>()
  for (const [line, n] of counts) {
    if (n >= REPEAT_THRESHOLD) running.add(line)
  }
  return running
}

export async function parsePdfFile(path: string): Promise<ParsedPdf> {
  const pdfjs = await loadPdfjs()
  const data = new Uint8Array(await readFile(path))
  return parsePdfBuffer(pdfjs, data, basename(path))
}

export async function parsePdfBuffer(
  pdfjs: any,
  data: Uint8Array,
  fallbackTitle: string,
): Promise<ParsedPdf> {
  const doc = await pdfjs.getDocument({
    data,
    useSystemFonts: false,
    isEvalSupported: false,
    disableFontFace: true,
    // Metrics for the standard 14 fonts; without them pdfjs can't measure
    // glyph widths and our line/word reconstruction degrades.
    standardFontDataUrl: standardFontsPath(),
  }).promise

  const pageTexts: string[] = []
  const imageOnlyPages: number[] = []
  let title = ''

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()

    // Rebuild lines using x/y geometry; pdfjs emits items in reading order but
    // without explicit line breaks, which would run paragraphs together.
    const lines = itemsToLines(content.items as any[])
    const text = lines.join('\n').replace(/[ \t]+/g, ' ').trim()

    if (!title && lines.length > 0) {
      const candidate = lines.find((l) => l.trim().length > 4 && l.trim().length < 90)
      if (candidate) title = candidate.trim()
    }

    if (text.replace(/\s/g, '').length < MIN_CHARS_PER_PAGE) {
      imageOnlyPages.push(i)
    }
    pageTexts.push(text)
    page.cleanup()
  }

  await doc.destroy()

  const full = pageTexts.join('\n')
  const pageLines = pageTexts.map((p) => p.split('\n'))
  const running = findRunningLines(pageLines)
  const chapters = detectChapters(pageLines, running)
  const chunks = chunkByChapter(pageTexts, chapters, running)

  return {
    title: sanitizeTitle(title) || fallbackTitle.replace(/\.pdf$/i, ''),
    pageCount: doc.numPages,
    chunks,
    chapters,
    imageOnlyPages,
    likelyScanned:
      doc.numPages > 0 && imageOnlyPages.length / doc.numPages > 0.5 && full.trim().length < 200,
  }
}

/**
 * Convert pdfjs text items into logical lines using vertical position.
 */
function itemsToLines(items: any[]): string[] {
  if (items.length === 0) return []

  interface Frag {
    x: number
    y: number
    text: string
  }
  const frags: Frag[] = []
  for (const it of items) {
    if (typeof it.str !== 'string') continue
    if (!it.str.trim() && !it.hasEOL) continue
    const y = it.transform?.[5] ?? 0
    const x = it.transform?.[4] ?? 0
    frags.push({ x, y, text: it.str })
  }
  if (frags.length === 0) return []

  // Group fragments whose baselines are within a tolerance of each other.
  const tolerance = 2.5
  const rows: Frag[][] = []
  let current: Frag[] = [frags[0]]
  let currentY = frags[0].y

  for (let i = 1; i < frags.length; i++) {
    const f = frags[i]
    if (Math.abs(f.y - currentY) <= tolerance) {
      current.push(f)
    } else {
      rows.push(current)
      current = [f]
      currentY = f.y
    }
  }
  rows.push(current)

  return rows.map((row) => {
    const sorted = row.slice().sort((a, b) => a.x - b.x)
    let out = ''
    let lastEnd: number | null = null
    for (const f of sorted) {
      // Insert a space when there's a horizontal gap between fragments.
      if (lastEnd !== null && f.x - lastEnd > 1.5) out += ' '
      out += f.text
      lastEnd = f.x + f.text.length * 4.5
    }
    return out.trim()
  })
}

function sanitizeTitle(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/^[\s\d.\-–—:|]+/, '')
    .trim()
}

/** Find chapter/unit headings across all pages, in reading order. */
function detectChapters(pageLines: string[][], running: Set<string>): string[] {
  const found: string[] = []
  const seen = new Set<string>()

  for (const lines of pageLines) {
    for (const line of lines) {
      const trimmed = line.trim()
      if (!isHeading(trimmed, running)) continue
      const key = trimmed.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      found.push(trimmed)
    }
  }
  return found
}

/**
 * Walk the document in reading order and split it into chunks that stay under
 * `maxChars` and break at paragraph boundaries.
 *
 * A chunk never spans two chapters: when a heading is reached the pending
 * buffer is flushed first, so each chunk carries the chapter it belongs to.
 */
export function chunkByChapter(
  pages: string[],
  chapters: string[],
  running: Set<string> = new Set(),
  maxChars = 6000,
): TextChunk[] {
  const chunks: TextChunk[] = []

  let buffer: string[] = []
  let bufferPage = 1
  let bufferPageEnd = 1
  let currentChapter: string | null = null

  const flush = () => {
    const text = buffer.join('\n\n').trim()
    if (text.length > 200) {
      chunks.push({
        index: chunks.length,
        text,
        page: bufferPage,
        pageEnd: Math.max(bufferPage, bufferPageEnd),
        chapter: currentChapter,
      })
    }
    buffer = []
  }

  for (let p = 0; p < pages.length; p++) {
    const pageText = pages[p].trim()
    if (!pageText) continue

    // Paragraphs, but keep the heading on its own line.
    for (const para of pageText.split(/\n{2,}/)) {
      const piece = para.trim()
      if (!piece) continue

      const headingIndex = chapters.findIndex(
        (c) => c.toLowerCase() === firstLine(piece).toLowerCase(),
      )

      if (headingIndex >= 0 && isHeading(firstLine(piece), running)) {
        flush()
        currentChapter = chapters[headingIndex]
        bufferPage = p + 1
        bufferPageEnd = p + 1
        buffer.push(piece)
        continue
      }

      if (buffer.length === 0) {
        bufferPage = p + 1
        bufferPageEnd = p + 1
      } else {
        // A chunk can run across pages; remember the furthest one it reaches.
        bufferPageEnd = p + 1
      }

      // Roll over when the next paragraph would overflow the budget.
      const pending = buffer.length > 0 ? buffer.join('\n\n').length + 2 : 0
      if (pending + piece.length > maxChars) {
        flush()
        bufferPage = p + 1
        bufferPageEnd = p + 1
      }
      buffer.push(piece)
    }
  }

  flush()
  return chunks
}

function firstLine(text: string): string {
  const line = text.split('\n')[0] ?? ''
  return line.trim()
}
