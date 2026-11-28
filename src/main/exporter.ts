/**
 * Deck exports.
 *
 * Anki .apkg is a zip containing a SQLite collection, so it is written by hand
 * here rather than pulling in a native SQLite dependency. The schema below is
 * the subset of Anki's schema that importers actually require.
 */
import { writeFile } from 'node:fs/promises'
import { createWriteStream, unlinkSync } from 'node:fs'
import { createHash } from 'node:crypto'
import type { Deck } from '../shared/types'
import { dirname, join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { nodeRequire } from './cjs'

/**
 * Load lazily so a missing optional dep never breaks app startup.
 * `node:sqlite` needs Electron's Node 22+; older runtimes fall back to CSV.
 */
let Archiver: any = null
let Sqlite: any = null

async function loadDeps() {
  if (!Archiver) {
    try {
      Archiver = nodeRequire('archiver')
    } catch {
      Archiver = false
    }
  }
  if (!Sqlite) {
    try {
      Sqlite = nodeRequire('node:sqlite')
    } catch {
      Sqlite = false
    }
  }
}

export async function exportDeck(deck: Deck, format: string, outPath: string): Promise<string> {
  switch (format) {
    case 'quizlet':
      return exportQuizlet(deck, outPath)
    case 'markdown':
      return exportMarkdown(deck, outPath)
    case 'pdf':
      return exportPrintableHtml(deck, outPath)
    case 'apkg':
      return exportAnki(deck, outPath)
    default:
      throw new Error(`Unsupported export format: ${format}`)
  }
}

/* ------------------------------ Quizlet CSV ---------------------------- */

function exportQuizlet(deck: Deck, outPath: string): Promise<string> {
  const rows = deck.cards.map((c) => {
    const front = c.type === 'mcq' ? `${c.front}\n${(c.options ?? []).join('\n')}` : c.front
    const back = c.type === 'mcq' ? `${c.back}` : c.back
    return `${csvCell(front)},${csvCell(back)}`
  })
  const header = 'Front,Back'
  return writeFile(outPath, `${header}\n${rows.join('\n')}\n`, 'utf8').then(() => outPath)
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

/* ------------------------------- Markdown ------------------------------ */

function exportMarkdown(deck: Deck, outPath: string): Promise<string> {
  const sections = deck.cards.map((card, i) => {
    const lines: string[] = []
    lines.push(`### ${i + 1}. ${card.front}`)
    if (card.type === 'mcq' && card.options) {
      lines.push('')
      card.options.forEach((opt, idx) => {
        const marker = idx === card.correctIndex ? '**✓**' : ' '
        lines.push(`${marker} ${opt}`)
      })
    }
    lines.push('')
    lines.push(`**Answer:** ${card.back}`)
    if (card.explanation) lines.push(`**Why:** ${card.explanation}`)
    if (card.sourcePage) lines.push(`*(p. ${card.sourcePage})*`)
    return lines.join('\n')
  })

  const body = `# ${deck.title}\n\n_${deck.cards.length} cards · source: ${deck.sourceFile}_\n\n---\n\n${sections.join('\n\n---\n\n')}\n`
  return writeFile(outPath, body, 'utf8').then(() => outPath)
}

/* ---------------------------- Printable HTML ---------------------------- */

function exportPrintableHtml(deck: Deck, outPath: string): Promise<string> {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  const cards = deck.cards
    .map((c) => {
      const options =
        c.type === 'mcq' && c.options
          ? `<ul class="opts">${c.options
              .map((o, i) => `<li class="${i === c.correctIndex ? 'correct' : ''}">${esc(o)}</li>`)
              .join('')}</ul>`
          : ''
      return `<div class="card"><p class="q">${esc(c.front)}</p>${options}<p class="a"><strong>Answer:</strong> ${esc(c.back)}</p>${
        c.explanation ? `<p class="why"><strong>Why:</strong> ${esc(c.explanation)}</p>` : ''
      }<p class="pg">${c.sourcePage ? `Page ${c.sourcePage}` : ''}</p></div>`
    })
    .join('')

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(deck.title)}</title>
<style>
  body{font-family:Georgia,serif;margin:32px;color:#111}
  h1{font-size:22px;border-bottom:2px solid #4f46e5;padding-bottom:8px}
  .meta{color:#666;font-size:12px;margin-bottom:24px}
  .card{border:1px solid #ddd;border-radius:8px;padding:14px 16px;margin-bottom:14px;break-inside:avoid}
  .q{font-weight:600;margin:0 0 8px}
  .opts{margin:6px 0 10px;padding-left:20px}
  .opts .correct{font-weight:bold;color:#065f46}
  .a{margin:6px 0}
  .why{color:#444;font-size:13px;margin:4px 0}
  .pg{color:#888;font-size:11px;margin:6px 0 0}
  @media print{.card{box-shadow:none}}
</style></head><body>
<h1>${esc(deck.title)}</h1>
<div class="meta">${deck.cards.length} cards · from ${esc(deck.sourceFile)}</div>
${cards}
</body></html>`

  return writeFile(outPath, html, 'utf8').then(() => outPath)
}

/* -------------------------------- Anki ---------------------------------- */

async function exportAnki(deck: Deck, outPath: string): Promise<string> {
  await loadDeps()

  if (!Sqlite) {
    throw new Error(
      'Anki export requires a Node build with node:sqlite. Use Quizlet CSV or Markdown instead.',
    )
  }
  if (!Archiver) {
    throw new Error('Anki export requires the "archiver" package.')
  }

  mkdirSync(dirname(outPath), { recursive: true })

  const tmpDb = join(dirname(outPath), `.collection-${Date.now()}.anki2`)
  const db = new Sqlite.DatabaseSync(tmpDb)

  db.exec(`
    CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null, dty integer not null, usn integer not null, ls integer not null);
    CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null);
    CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null, flags integer not null, data text not null);
    CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, type integer not null);
    CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null);
    CREATE INDEX ix_notes_usn on notes (usn);
    CREATE INDEX ix_cards_usn on cards (usn);
    CREATE INDEX ix_revlog_usn on revlog (usn);
    CREATE INDEX ix_cards_nid on cards (nid);
  `)

  const now = Math.floor(Date.now() / 1000)
  const dayCutoff = Math.floor((Date.now() - 4 * 86400) / 1000)
  const colId = Date.now()

  db.prepare('INSERT INTO col VALUES (?,?,?,?,?,?,?,?)').run(
    colId, dayCutoff, now, now, 11, 0, 0, 0,
  )

  // Model 1607393819 = basic; 1736820773 = basic (type 1, reversed) for T/F.
  const BASIC = 1607393819
  const BASIC_REVERSED = 1736820773
  const CLOZE = 1945554788

  const insertNote = db.prepare(
    'INSERT INTO notes (id, guid, mid, mod, usn, tags, flds, sfld, csum, flags, data) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
  )
  const insertCard = db.prepare(
    'INSERT INTO cards (id, nid, did, ord, mod, usn, type, queue, due, ivl, factor, reps, lapses, left, odue, odid, flags, data) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
  )

  let noteId = now
  let cardId = now

  deck.cards.forEach((card, i) => {
    const noteNid = noteId + i
    const cardCid = cardId + i

    let model = BASIC
    let fields = `${card.front}\n${card.back}`

    if (card.type === 'mcq' && card.options) {
      model = 1736820773 // basic (type 1, multiple choice)
      fields = `${card.front}\n${card.options.join('\n')}\n${card.correctIndex}`
    } else if (card.type === 'truefalse') {
      model = BASIC_REVERSED
      fields = `${card.front}\n${card.back}`
    } else if (card.type === 'fillblank') {
      model = CLOZE
      fields = `${card.front}\n${card.back}`
    }

    const sfld = fields.split('\n')[0]
    insertNote.run(
      noteNid,
      (Math.random() * 1e9).toFixed(0).slice(0, 10),
      model,
      now,
      -1,
      ` amex::education::${deck.title.replace(/\s+/g, '_')} `,
      fields,
      sfld,
      fieldChecksum(sfld),
      0,
      '',
    )

    insertCard.run(
      cardCid, noteNid, model, 0, now, -1, 0, 0, i, 0, 2500, 0, 0, 0, 0, 0, 0, '',
    )
  })

  db.close()

  // Zip collection.anki2 into an .apkg
  await new Promise<void>((resolve, reject) => {
    const output = createWriteStream(outPath)
    const archive = Archiver('zip', { zlib: { level: 9 } })
    output.on('close', () => resolve())
    archive.on('error', reject)
    archive.pipe(output)
    archive.file(tmpDb, { name: 'collection.anki2' })
    archive.append('{}', { name: 'media' })
    archive.finalize()
  })

  unlinkSync(tmpDb)

  return outPath
}

/** Anki's checksum: first 8 hex chars of sha1 of the sort field, as int. */
function fieldChecksum(text: string): number {
  const sha1 = createHash('sha1').update(text, 'utf8').digest('hex').slice(0, 8)
  return parseInt(sha1, 16)
}
