import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Layers, Play, BookOpen } from 'lucide-react'
import type { Deck, Unit } from '@shared/types'
import { cn } from '../lib/cn'

interface Props {
  decks: Deck[]
  onOpenBook: (deckId: string) => void
  onStudy: (deckId: string, unitNumber: number) => void
  onInteractive: (deckId: string, unit: Unit & { number: number }) => void
}

/** Curriculum books, classified by grade and subject, then unit, then sub-topic. */
export function BooksPage({ decks, onOpenBook, onStudy, onInteractive }: Props) {
  const books = useMemo(() => decks.filter((d) => d.grade != null), [decks])
  // Grades 10, 11 and 12 always appear, even before a grade has any imported subjects.
  const grades = useMemo(
    () => [...new Set([10, 11, 12, ...books.map((b) => b.grade!)])].sort((a, b) => a - b),
    [books],
  )
  const [openGrade, setOpenGrade] = useState<number | null>(null)
  const [openBook, setOpenBook] = useState<string | null>(null)
  const [openUnit, setOpenUnit] = useState<string | null>(null)
  const [openSub, setOpenSub] = useState<number | null>(null)

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">

      {grades.map((grade) => {
        const gradeBooks = books.filter((b) => b.grade === grade)
        const gradeOpen = openGrade === grade
        return (
          <section key={grade} className="card-surface p-4">
            <button
              onClick={() => setOpenGrade(gradeOpen ? null : grade)}
              className="flex w-full items-center gap-2 text-left text-base font-semibold text-ink dark:text-ink-dark"
            >
              {gradeOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              Grade {grade}
              <span className="ml-auto text-xs font-normal text-ink-muted dark:text-ink-dark-muted">
                {gradeBooks.length} books
              </span>
            </button>

            {gradeOpen && (
              <div className="mt-3 space-y-2">
                {gradeBooks.length === 0 && (
                  <p className="px-3 py-2 text-sm text-ink-muted dark:text-ink-dark-muted">
                    No subjects for Grade {grade} yet.
                  </p>
                )}
                {gradeBooks.map((book) => {
                  const bookOpen = openBook === book.id
                  const units = groupUnits(book.units)
                  return (
                    <div key={book.id} className="rounded-xl border border-border dark:border-border-dark">
                      <button
                        onClick={() => {
                          setOpenBook(bookOpen ? null : book.id)
                          setOpenUnit(null)
                          setOpenSub(null)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-ink dark:text-ink-dark"
                      >
                        {bookOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        <span>{book.subject ?? book.title}</span>
                        <span className="ml-auto text-xs font-normal text-ink-muted dark:text-ink-dark-muted">
                          {book.units.length} sub-topics · {book.cards.length} questions
                        </span>
                      </button>

                      {bookOpen && (
                        <div className="space-y-2 px-3 pb-3">
                          <button
                            onClick={() => onOpenBook(book.id)}
                            disabled={!book.sourcePath}
                            title={book.sourcePath ? 'Read the whole PDF' : 'The PDF for this subject is not linked'}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-sm text-white disabled:opacity-40"
                          >
                            <BookOpen className="h-4 w-4" /> Open PDF
                          </button>
                          {units.length === 0 && (
                            <p className="text-sm text-ink-muted dark:text-ink-dark-muted">
                              Sub-topics for this subject are not written yet. Use Open PDF to read it.
                            </p>
                          )}
                          {units.map((unit) => {
                            const unitKey = `${book.id}::${unit.title}`
                            const unitOpen = openUnit === unitKey
                            return (
                            <div key={unit.title}>
                              <button
                                onClick={() => {
                                  setOpenUnit(unitOpen ? null : unitKey)
                                  setOpenSub(null)
                                }}
                                className="flex w-full items-center gap-2 pt-2 text-left text-xs font-semibold uppercase tracking-wide text-ink-muted dark:text-ink-dark-muted"
                              >
                                {unitOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                <span>{unit.title}</span>
                                <span className="ml-auto font-normal normal-case">{unit.subs.length} sub-topics</span>
                              </button>
                              {unitOpen && (
                              <ul className="mt-1 space-y-1">
                                {unit.subs.map((sub) => {
                                  const isOpen = openSub === sub.number
                                  const questions = book.cards.filter((c) => c.unit === sub.number).length
                                  return (
                                    <li key={sub.number} className="rounded-lg bg-surface-raised/60 dark:bg-surface-dark-raised/60">
                                      <button
                                        onClick={() => setOpenSub(isOpen ? null : sub.number)}
                                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-ink dark:text-ink-dark"
                                      >
                                        <span className="font-mono text-xs text-ink-muted dark:text-ink-dark-muted">
                                          {sub.subtopicKey}
                                        </span>
                                        <span>{sub.name.replace(/^\S+\s/, '')}</span>
                                        <span className="ml-auto text-xs text-ink-muted dark:text-ink-dark-muted">{questions} Q</span>
                                      </button>

                                      {isOpen && (
                                        <div className="space-y-3 border-t border-border px-3 py-3 text-sm dark:border-border-dark">
                                          {sub.summary ? (
                                            <p className="leading-relaxed text-ink dark:text-ink-dark">{sub.summary}</p>
                                          ) : (
                                            <p className="text-ink-muted dark:text-ink-dark-muted">Notes for this sub-topic are not written yet.</p>
                                          )}
                                          {sub.details && sub.details.length > 0 && (
                                            <div className="space-y-3">
                                              {sub.details.map((d) => (
                                                <section key={d.heading}>
                                                  <h4 className="font-semibold text-ink dark:text-ink-dark">{d.heading}</h4>
                                                  {d.body.split(/\n\n+/).map((para, i) => (
                                                    <p key={i} className="mt-1 leading-relaxed text-ink dark:text-ink-dark">{para}</p>
                                                  ))}
                                                </section>
                                              ))}
                                            </div>
                                          )}
                                          {sub.keyPoints.length > 0 && (
                                            <ul className="list-disc space-y-1 pl-5 text-ink dark:text-ink-dark">
                                              {sub.keyPoints.map((k) => (
                                                <li key={k}>{k}</li>
                                              ))}
                                            </ul>
                                          )}
                                          <div className="flex flex-wrap gap-2">
                                            <button
                                              onClick={() => onStudy(book.id, sub.number)}
                                              disabled={!book.sourcePath}
                                              className={cn(
                                                'inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-white disabled:opacity-40',
                                              )}
                                            >
                                              <BookOpen className="h-4 w-4" /> Read in PDF
                                            </button>
                                            <button
                                              onClick={() =>
                                                onInteractive(book.id, {
                                                  name: sub.name,
                                                  number: sub.number,
                                                  kind: sub.kind,
                                                  pageStart: sub.pageStart,
                                                  pageEnd: sub.pageEnd,
                                                  summary: sub.summary,
                                                  keyPoints: sub.keyPoints,
                                                  cardCount: sub.cardCount,
                                                })
                                              }
                                              disabled={questions === 0}
                                              className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-ink disabled:opacity-40 dark:border-border-dark dark:text-ink-dark"
                                            >
                                              <Play className="h-4 w-4" /> Interactive
                                            </button>
                                            <span className="inline-flex items-center gap-1 self-center text-xs text-ink-muted dark:text-ink-dark-muted">
                                              <Layers className="h-3.5 w-3.5" /> pages {sub.pageStart}–{sub.pageEnd}
                                            </span>
                                          </div>
                                        </div>
                                      )}
                                    </li>
                                  )
                                })}
                              </ul>
                              )}
                            </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

/** Groups a book's sub-topics under their unit, keeping the book's order. */
function groupUnits(units: Unit[]): { title: string; subs: SubTopic[] }[] {
  const groups: { title: string; subs: SubTopic[] }[] = []
  for (const u of units) {
    if (u.number == null) continue
    const sub: SubTopic = { ...u, number: u.number }
    const title = u.parent ?? u.name
    const last = groups[groups.length - 1]
    if (last && last.title === title) last.subs.push(sub)
    else groups.push({ title, subs: [sub] })
  }
  return groups
}

/** A sub-topic always has a unit number, so it can be studied on its own. */
type SubTopic = Unit & { number: number }
