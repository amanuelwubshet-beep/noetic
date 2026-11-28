import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  FileText,
  Lightbulb,
  ListChecks,
  Play,
  Target,
} from 'lucide-react'

import { Button } from '../components/Button'
import { EmptyState } from '../components/Banner'
import { ProgressBar } from '../components/Progress'
import { WorkedSolution } from '../components/WorkedSolution'
import { cn } from '../lib/cn'
import type { Card, Deck, ReviewState, Unit } from '@shared/types'

/** Short label like "Unit 3" for a unit heading. */
function label(unit: Unit): string {
  if (unit.kind && unit.number !== null) return `${unit.kind} ${unit.number}`
  return unit.name
}

/**
 * Questions that belong to a unit.
 *
 * Cards tagged with a unit number are matched on that tag. Older decks have
 * no tags, so fall back to the unit's page range.
 */
function questionsFor(unit: Unit, cards: Card[]): Card[] {
  const tagged = cards.some((c) => c.unit !== undefined)
  if (tagged) return cards.filter((c) => c.unit === unit.number)
  return cards.filter(
    (c) =>
      c.sourcePage !== undefined &&
      c.sourcePage >= unit.pageStart &&
      c.sourcePage <= unit.pageEnd,
  )
}

interface Tally {
  total: number
  answered: number
  correct: number
  attempts: number
}

/** Totals for a set of questions, from the saved review progress. */
function tally(cards: Card[], progress: Record<string, ReviewState>): Tally {
  let answered = 0
  let correct = 0
  let attempts = 0
  for (const c of cards) {
    const p = progress[c.id]
    if (!p || p.reviews === 0) continue
    answered++
    correct += p.correct
    attempts += p.reviews
  }
  return { total: cards.length, answered, correct, attempts }
}

function percent(part: number, whole: number): string {
  if (whole === 0) return '—'
  return `${Math.round((part / whole) * 100)}%`
}

export function UnitsPage({
  decks,
  progress,
  onStudy,
  onChanged,
  initialDeckId,
  focusUnit,
}: {
  decks: Deck[]
  progress: Record<string, ReviewState>
  onStudy: (deckId: string) => void
  /** Called after an answer is saved so the totals reload. */
  onChanged: () => void
  /** Deck to open first, e.g. from a search result. */
  initialDeckId?: string
  /** Unit to expand, e.g. from a search result. */
  focusUnit?: string
}) {
  // Units are shown per deck so summaries stay attached to their source.
  const [deckId, setDeckId] = useState<string>(
    decks.some((d) => d.id === initialDeckId) ? (initialDeckId as string) : (decks[0]?.id ?? ''),
  )
  const deck = decks.find((d) => d.id === deckId) ?? decks[0] ?? null

  const units = deck?.units ?? []

  if (decks.length === 0 || !deck) {
    return (
      <div className="mx-auto max-w-4xl px-8 py-8">
        <EmptyState
          icon={<FileText className="h-7 w-7" />}
          title="No units yet"
          description="Import a textbook and generate cards — each unit gets its own summary and question set."
        />
      </div>
    )
  }

  const deckTally = tally(deck.cards, progress)
  const deckDone = deckTally.total > 0 && deckTally.answered === deckTally.total

  return (
    <div className="mx-auto max-w-4xl px-8 py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">
            Units
          </h1>
          <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
            {units.length === 0
              ? 'Summaries appear here once a deck is generated.'
              : `${units.length} unit${units.length === 1 ? '' : 's'} in ${deck.title}`}
          </p>
        </div>

        {decks.length > 1 && (
          <select
            value={deck.id}
            onChange={(e) => setDeckId(e.target.value)}
            className="max-w-[240px] rounded-xl border border-border bg-surface-raised px-3 py-2 text-sm outline-none dark:border-border-dark dark:bg-surface-dark-raised"
          >
            {decks.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        )}
      </header>

      {deckTally.total > 0 && (
        <section className="card-surface mb-6 p-5">
          <div className="grid grid-cols-3 gap-4">
            <Stat
              icon={<ListChecks className="h-3.5 w-3.5" />}
              label="Answered"
              value={`${deckTally.answered} / ${deckTally.total}`}
            />
            <Stat
              icon={<Target className="h-3.5 w-3.5" />}
              label="Accuracy"
              value={percent(deckTally.correct, deckTally.attempts)}
            />
            <Stat
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
              label="Status"
              value={deckDone ? 'Complete' : deckTally.answered > 0 ? 'In progress' : 'Not started'}
            />
          </div>
          <ProgressBar
            className="mt-4 h-2"
            value={deckTally.answered / deckTally.total}
            tone={deckDone ? 'success' : 'brand'}
          />
        </section>
      )}

      {units.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="h-7 w-7" />}
          title="No summaries in this deck"
          description="Re-import the textbook with “Summarise each unit” enabled to generate an overview and key points for every unit."
          action={
            <Button onClick={() => onStudy(deck.id)} icon={<Play className="h-4 w-4" />}>
              Study this deck
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {units.map((unit, i) => (
            <UnitCard
              key={unit.name + i}
              unit={unit}
              index={i}
              questions={questionsFor(unit, deck.cards)}
              progress={progress}
              onChanged={onChanged}
              focused={unit.name === focusUnit}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint dark:text-ink-dark-faint">
        {icon}
        {label}
      </div>
      <div className="mt-1 truncate text-lg font-semibold text-ink dark:text-ink-dark">{value}</div>
    </div>
  )
}

function UnitCard({
  unit,
  index,
  questions,
  progress,
  onChanged,
  focused,
}: {
  unit: Unit
  index: number
  questions: Card[]
  progress: Record<string, ReviewState>
  onChanged: () => void
  /** Opened from a search result: start expanded. */
  focused?: boolean
}) {
  const [open, setOpen] = useState(index === 0 || focused)
  const pages =
    unit.pageEnd > unit.pageStart ? `pp. ${unit.pageStart}–${unit.pageEnd}` : `p. ${unit.pageStart}`
  const count = questions.length
  const t = tally(questions, progress)
  const done = count > 0 && t.answered === count

  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.25) }}
      className="card-surface overflow-hidden"
    >
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-4 p-5 text-left transition-colors hover:bg-surface-raised dark:hover:bg-surface-dark-raised"
      >
        <div className="grid h-11 w-11 shrink-0 place-items-center text-lg font-semibold text-ink-faint">
          {done ? (
            <CheckCircle2 className="h-5 w-5 text-success" />
          ) : (
            <span>{unit.number ?? index + 1}</span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
              {label(unit)}
            </span>
            <span className="text-[11px] text-ink-faint dark:text-ink-dark-faint">{pages}</span>
          </div>
          <h3 className="mt-1 truncate text-[15px] font-semibold text-ink dark:text-ink-dark">
            {unit.name}
          </h3>
          {count > 0 && (
            <ProgressBar
              className="mt-2.5 h-1.5"
              value={t.answered / count}
              tone={done ? 'success' : 'brand'}
            />
          )}
        </div>

        <div className="hidden shrink-0 items-center gap-4 text-[11px] text-ink-faint dark:text-ink-dark-faint sm:flex">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <ListChecks className="h-3 w-3" />
            {t.answered}/{count} answered
          </span>
          {t.attempts > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Target className="h-3 w-3" />
              {percent(t.correct, t.attempts)} correct
            </span>
          )}
          {unit.keyPoints.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <Lightbulb className="h-3 w-3" />
              {unit.keyPoints.length} points
            </span>
          )}
        </div>

        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-ink-faint transition-transform duration-200',
            open && 'rotate-180',
          )}
        />
      </button>

      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          <div className="space-y-5 border-t border-border px-5 py-5 dark:border-border-dark">
            {unit.summary ? (
              <p className="text-sm leading-relaxed text-ink-muted dark:text-ink-dark-muted">
                {unit.summary}
              </p>
            ) : (
              <p className="text-sm italic text-ink-faint dark:text-ink-dark-faint">
                No summary was generated for this unit.
              </p>
            )}

            {unit.keyPoints.length > 0 && (
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint dark:text-ink-dark-faint">
                  <Lightbulb className="h-3.5 w-3.5 text-warning" />
                  Key points
                </div>
                <ul className="space-y-1.5">
                  {unit.keyPoints.map((point, i) => (
                    <li key={i} className="flex gap-2.5 text-sm text-ink-muted dark:text-ink-dark-muted">
                      <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-brand-400" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint dark:text-ink-dark-faint">
                <BookOpen className="h-3.5 w-3.5" />
                Questions in this unit ({count})
              </div>

              {count === 0 ? (
                <p className="text-sm italic text-ink-faint dark:text-ink-dark-faint">
                  No questions are linked to this unit yet.
                </p>
              ) : (
                <>
                  {t.answered > 0 && (
                    <p className="mb-3 text-[12px] font-medium text-ink-muted dark:text-ink-dark-muted">
                      {t.correct} of {t.attempts} correct so far
                    </p>
                  )}
                  <ol className="max-h-[480px] space-y-3 overflow-y-auto pr-1">
                    {questions.map((q, i) => (
                      <QuestionItem
                        key={q.id}
                        q={q}
                        index={i}
                        prior={progress[q.id]}
                        onSaved={onChanged}
                      />
                    ))}
                  </ol>
                </>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </motion.article>
  )
}

/**
 * One multiple-choice question. The first pick is the answer: it is scored,
 * sent to the review scheduler, and then the options are locked.
 */
function QuestionItem({
  q,
  index,
  prior,
  onSaved,
}: {
  q: Card
  index: number
  prior: ReviewState | undefined
  onSaved: () => void
}) {
  const [picked, setPicked] = useState<number | null>(null)
  const [shownAt] = useState(() => Date.now())
  const isMcq = Array.isArray(q.options) && q.options.length > 0
  const correctIndex = q.correctIndex ?? -1
  const answeredBefore = prior !== undefined && prior.reviews > 0

  async function pick(j: number) {
    if (picked !== null) return
    const ok = j === correctIndex
    setPicked(j)
    try {
      await window.amex.reviewCard(q.id, ok, Date.now() - shownAt)
    } catch {
      /* the answer still shows locally if the save fails */
    }
    onSaved()
  }

  return (
    <li className="rounded-xl border border-border p-3.5 dark:border-border-dark">
      <div className="flex items-start gap-2.5">
        <span className="mt-px shrink-0 text-[11px] font-semibold text-ink-faint dark:text-ink-dark-faint">
          {index + 1}.
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium text-ink dark:text-ink-dark">{q.front}</p>
            {answeredBefore && picked === null && (
              <span
                className={cn(
                  'shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                  prior!.lastResult === 'correct'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
                )}
              >
                Answered · {prior!.lastResult === 'correct' ? 'correct' : 'wrong'}
              </span>
            )}
          </div>

          {isMcq ? (
            <div className="mt-2 space-y-1.5">
              {q.options!.map((opt, j) => {
                const isCorrect = j === correctIndex
                const isPicked = j === picked
                const reveal = picked !== null
                return (
                  <button
                    key={j}
                    type="button"
                    disabled={reveal}
                    onClick={() => void pick(j)}
                    className={cn(
                      'flex w-full items-start gap-2.5 rounded-2xl border border-border px-3.5 py-2.5 text-left text-[13px] shadow-clay transition-all duration-200',
                      !reveal &&
                        'bg-surface-raised  hover:-translate-y-0.5 hover:border-white/90 hover:bg-surface hover:shadow-lift active:translate-y-0.5 active:shadow-clay-press dark:border-border-dark dark:bg-surface-dark-raised dark:hover:bg-white/[0.12]',
                      reveal && isCorrect &&
                        'border-emerald-500 bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
                      reveal && isPicked && !isCorrect &&
                        'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
                      reveal && !isCorrect && !isPicked &&
                        'border-border text-ink-faint opacity-70 dark:border-border-dark',
                    )}
                  >
                    <span className="shrink-0 font-semibold">{String.fromCharCode(65 + j)}.</span>
                    <span className="min-w-0 flex-1">{opt}</span>
                    {reveal && isCorrect && <span aria-hidden>✓</span>}
                    {reveal && isPicked && !isCorrect && <span aria-hidden>✗</span>}
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="mt-1.5 text-[13px] text-ink-muted dark:text-ink-dark-muted">{q.back}</p>
          )}

          {picked !== null && (
            <div className="mt-2 text-[12px]">
              <p
                className={cn(
                  'font-semibold',
                  picked === correctIndex
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400',
                )}
              >
                {picked === correctIndex ? 'Correct!' : 'Not quite.'}
              </p>
              {q.explanation && (
                <p className="mt-0.5 text-ink-muted dark:text-ink-dark-muted">{q.explanation}</p>
              )}
              {picked !== correctIndex && <WorkedSolution cardId={q.id} />}
            </div>
          )}

          <p className="mt-2 text-[11px] text-ink-faint dark:text-ink-dark-faint">
            Textbook p. {q.sourcePage}
          </p>
        </div>
      </div>
    </li>
  )
}
