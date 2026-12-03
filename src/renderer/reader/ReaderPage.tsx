import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, FileText, ZoomIn, ZoomOut } from 'lucide-react'
import type { Card, Deck } from '@shared/types'
import { Button } from '../components/Button'
import { cn } from '../lib/cn'
import { PdfCanvas } from './PdfCanvas'
import { openBook } from './pdfBook'

export interface ReadingTarget {
  deckId: string
  page: number
}

/** The Reader section: pick a book, then read its original PDF with its sub-topics beside it. */
export function ReaderPage({
  decks,
  reading,
  onOpen,
  onClose,
}: {
  decks: Deck[]
  reading: ReadingTarget | null
  onOpen: (deckId: string, page?: number) => void
  onClose: () => void
}) {
  const books = useMemo(() => decks.filter((d) => d.sourcePath && d.grade != null), [decks])
  const deck = reading ? books.find((d) => d.id === reading.deckId) ?? null : null

  if (!deck) return <BookPicker books={books} onOpen={onOpen} />
  return <Viewer key={deck.id} deck={deck} startPage={reading?.page ?? 1} onClose={onClose} />
}

/** Definitions (flashcards) and worked solutions (questions with a solution) for one sub-topic. */
function recapCards(cards: Card[], unitNumber: number | null | undefined) {
  if (unitNumber == null) return { definitions: [] as Card[], problems: [] as Card[] }
  const mine = cards.filter((c) => c.unit === unitNumber)
  return {
    definitions: mine.filter((c) => c.type === 'flashcard' && c.front && c.back),
    problems: mine.filter((c) => (c.solution || c.explanation) && c.type !== 'flashcard'),
  }
}

/** Shows definitions and how to solve problems. `limit` keeps the recap short. */
function DefinitionsAndSolutions({ cards, unitNumber, limit }: { cards: Card[]; unitNumber?: number | null; limit?: number }) {
  const { definitions, problems } = recapCards(cards, unitNumber)
  const defs = limit ? definitions.slice(0, limit) : definitions
  const probs = limit ? problems.slice(0, Math.max(1, Math.floor(limit / 2))) : problems
  if (defs.length === 0 && probs.length === 0) return null
  return (
    <div className="space-y-4">
      {defs.length > 0 && (
        <section className="space-y-1.5">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Definitions</h4>
          <ul className="space-y-1.5 text-sm">
            {defs.map((c) => (
              <li key={c.id} className="text-ink dark:text-ink-dark">
                <span className="font-medium">{c.front.replace(/\?$/, '')}</span>
                <span className="text-ink-muted dark:text-ink-dark-muted"> — {c.back}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {probs.length > 0 && (
        <section className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-faint">How to solve</h4>
          {probs.map((c) => (
            <div key={c.id} className="space-y-1 rounded-xl bg-surface p-3 text-sm dark:bg-surface-dark-raised">
              <div className="font-medium text-ink dark:text-ink-dark">{c.front}</div>
              <div className="text-ink-muted dark:text-ink-dark-muted">
                Answer: {c.type === 'mcq' && c.options && c.correctIndex != null ? c.options[c.correctIndex] : c.back}
              </div>
              <div className="whitespace-pre-line leading-relaxed text-ink dark:text-ink-dark">{c.solution || c.explanation}</div>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}

function BookPicker({ books, onOpen }: { books: Deck[]; onOpen: (deckId: string, page?: number) => void }) {
  const grades = [...new Set(books.map((b) => b.grade!))].sort((a, b) => a - b)
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-8 py-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">Reader</h1>
        <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">Read the original textbook PDFs.</p>
      </header>
      {books.length === 0 && (
        <p className="text-sm text-ink-muted dark:text-ink-dark-muted">No textbook PDFs are linked yet.</p>
      )}
      {grades.map((grade) => (
        <section key={grade} className="space-y-2">
          <h2 className="text-sm font-semibold text-ink dark:text-ink-dark">Grade {grade}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {books
              .filter((b) => b.grade === grade)
              .map((b) => (
                <button
                  key={b.id}
                  onClick={() => onOpen(b.id, 1)}
                  className="card-surface flex items-center gap-3 p-4 text-left hover:border-brand-400"
                >
                  <FileText className="h-5 w-5 shrink-0 text-brand-600" />
                  <span className="truncate text-sm font-medium text-ink dark:text-ink-dark">{b.subject ?? b.title}</span>
                </button>
              ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function Viewer({ deck, startPage, onClose }: { deck: Deck; startPage: number; onClose: () => void }) {
  const [page, setPage] = useState(startPage)
  const [numPages, setNumPages] = useState(0)
  const [zoom, setZoom] = useState(1.2)
  // The PDF page is shown by default, with the recap under it; the detailed notes are one click away.
  const [view, setView] = useState<'notes' | 'pdf'>('pdf')
  const subtopics = useMemo(() => deck.units.filter((u) => u.subtopicKey), [deck])
  const current = subtopics.find((u) => page >= u.pageStart && page <= u.pageEnd) ?? null

  // Arrow keys turn pages.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') setPage((p) => Math.min(numPages || p, p + 1))
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') setPage((p) => Math.max(1, p - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [numPages])

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 px-6 py-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" className="ml-[50px] shrink-0" onClick={onClose} icon={<ChevronLeft className="h-4 w-4" />}>
          Books
        </Button>
        <h1 className="min-w-0 flex-1 truncate text-base font-semibold text-ink dark:text-ink-dark">
          {deck.title}
        </h1>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex shrink-0 items-center gap-1 rounded-xl bg-surface-raised p-1 dark:bg-surface-dark-raised">
          {(['notes', 'pdf'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn(
                'rounded-lg px-3 py-1 text-xs font-medium',
                view === v ? 'bg-brand-600 text-white' : 'text-ink-muted hover:text-ink dark:text-ink-dark-muted',
              )}
            >
              {v === 'notes' ? 'Notes' : 'PDF'}
            </button>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))} icon={<ZoomOut className="h-4 w-4" />} />
          <Button variant="outline" size="sm" onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.2).toFixed(2)))} icon={<ZoomIn className="h-4 w-4" />} />
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <Button variant="outline" size="sm" className="shrink-0" aria-label="Previous page" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} icon={<ChevronLeft className="h-4 w-4" />} />
          <span className="min-w-[7rem] shrink-0 text-center text-sm text-ink-muted dark:text-ink-dark-muted">
            Page {page}{numPages ? ` of ${numPages}` : ''}
          </span>
          <Button variant="outline" size="sm" className="shrink-0" aria-label="Next page" onClick={() => setPage((p) => Math.min(numPages || p, p + 1))} disabled={!numPages || page >= numPages} icon={<ChevronRight className="h-4 w-4" />} />
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="card-surface flex min-h-0 flex-col p-3">
          <div className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-ink-faint">Sub-topics</div>
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {subtopics.length === 0 && (
              <li className="px-2 py-2 text-sm text-ink-muted dark:text-ink-dark-muted">No sub-topics are listed.</li>
            )}
            {subtopics.map((u) => (
              <li key={u.subtopicKey}>
                <button
                  onClick={() => setPage(u.pageStart)}
                  className={cn(
                    'w-full rounded-lg px-2 py-1.5 text-left text-sm',
                    current?.subtopicKey === u.subtopicKey
                      ? 'bg-brand-50 font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                      : 'text-ink hover:bg-surface-raised dark:text-ink-dark dark:hover:bg-surface-dark-raised',
                  )}
                >
                  <span className="mr-1.5 font-mono text-xs text-ink-faint">{u.subtopicKey}</span>
                  {u.name.replace(/^\S+\s/, '')}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="card-surface min-h-0 overflow-auto p-5">
          {view === 'pdf' ? (
            <>
              <PdfCanvas deckId={deck.id} page={page} zoom={zoom} onLoaded={setNumPages} />
              {current && (current.summary || current.keyPoints.length > 0) && (
                <div className="mt-4 border-t border-border pt-3 dark:border-border-dark">
                  <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-faint">
                    Recap · {current.subtopicKey} {current.name.replace(/^\S+\s/, '')}
                  </div>
                  {current.summary && <p className="text-sm leading-relaxed text-ink dark:text-ink-dark">{current.summary}</p>}
                  {current.keyPoints.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-muted dark:text-ink-dark-muted">
                      {current.keyPoints.slice(0, 3).map((k) => (
                        <li key={k}>{k}</li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3">
                    <DefinitionsAndSolutions cards={deck.cards} unitNumber={current.number} limit={4} />
                  </div>
                </div>
              )}
            </>
          ) : (
            <NotesPanel unit={current} page={page} cards={deck.cards} />
          )}
          {view === 'notes' && <PdfLoader deckId={deck.id} onLoaded={setNumPages} />}
        </section>
      </div>
    </div>
  )
}

/** Loads the book once in the background so the page count is known while notes are shown. */
function PdfLoader({ deckId, onLoaded }: { deckId: string; onLoaded: (n: number) => void }) {
  useEffect(() => {
    let cancelled = false
    void openBook(deckId).then((d) => {
      if (!cancelled) onLoaded(d.numPages)
    }).catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [deckId, onLoaded])
  return null
}

/** The detailed notes for the sub-topic on the current page. */
function NotesPanel({ unit, page, cards }: { unit: Deck['units'][number] | null; page: number; cards: Card[] }) {
  if (!unit) {
    return <p className="text-sm text-ink-muted dark:text-ink-dark-muted">Page {page} is not part of a listed sub-topic.</p>
  }
  return (
    <article className="mx-auto max-w-2xl space-y-5">
      <header className="space-y-1">
        <div className="text-xs font-mono text-ink-faint">{unit.subtopicKey}</div>
        <h2 className="text-xl font-semibold tracking-tight text-ink dark:text-ink-dark">
          {unit.name.replace(/^\S+\s/, '')}
        </h2>
        <div className="text-xs text-ink-faint">Pages {unit.pageStart}–{unit.pageEnd}</div>
      </header>

      {unit.summary && <p className="text-sm leading-relaxed text-ink dark:text-ink-dark">{unit.summary}</p>}

      {unit.keyPoints.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-ink dark:text-ink-dark">Key points</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink dark:text-ink-dark">
            {unit.keyPoints.map((k) => (
              <li key={k}>{k}</li>
            ))}
          </ul>
        </section>
      )}

      {(unit.details ?? []).map((d) => (
        <section key={d.heading} className="space-y-2">
          <h3 className="text-sm font-semibold text-ink dark:text-ink-dark">{d.heading}</h3>
          {d.body.split(/\n\n+/).map((para, i) => (
            <p key={i} className="text-sm leading-relaxed text-ink dark:text-ink-dark">
              {para}
            </p>
          ))}
        </section>
      ))}

      <DefinitionsAndSolutions cards={cards} unitNumber={unit.number} />

      {!unit.summary && (unit.details ?? []).length === 0 && (
        <p className="text-sm text-ink-muted dark:text-ink-dark-muted">Notes for this sub-topic are not written yet. Switch to PDF to read it.</p>
      )}
    </article>
  )
}
