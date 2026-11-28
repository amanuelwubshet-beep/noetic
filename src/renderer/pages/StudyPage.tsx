import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BookOpen,
  Check,
  ChevronLeft,
  Lightbulb,
  RotateCcw,
  Shuffle,
  X,
} from 'lucide-react'

import { Button } from '../components/Button'
import { EmptyState, Banner } from '../components/Banner'
import { ProgressBar } from '../components/Progress'
import { OptionBar } from '../components/OptionBar'
import { WorkedSolution } from '../components/WorkedSolution'
import { cn } from '../lib/cn'
import { dueLabel, isDue } from '@shared/sm2'
import { cardLevel, LEVEL_INFO, type Level } from '@shared/levels'
import type { Card, Deck } from '@shared/types'

type Mode = 'due' | 'all' | 'wrong'

export function StudyPage({
  deck,
  allDecks,
  onPickDeck,
  onChanged,
  unitFilter = null,
  levelFilter = null,
}: {
  deck: Deck | null
  allDecks: Deck[]
  onPickDeck: (deckId: string) => void
  onChanged: () => Promise<void> | void
  /** Unit numbers to limit the session to; null means the whole subject. */
  unitFilter?: number[] | null
  /** Only questions at this difficulty; null means every level. */
  levelFilter?: Level | null
}) {
  const [mode, setMode] = useState<Mode>('due')
  const [order, setOrder] = useState<Card[]>([])
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const [sessionStats, setSessionStats] = useState({ seen: 0, correct: 0 })
  const [finished, setFinished] = useState(false)
  const startedAt = useRef<number>(Date.now())

  /**
   * Build the queue only when the deck identity or the mode changes.
   *
   * Reviewing a card mutates its scheduling state and the parent hands us a
   * new deck object, so depending on the card count here would rebuild the
   * queue after every answer and reset the session to card one.
   */
  const deckId = deck?.id ?? null
  const unitKey = unitFilter ? unitFilter.join(',') : ''
  useEffect(() => {
    if (!deck) return
    const now = new Date()
    let pool: Card[]

    const inUnits = unitFilter ? deck.cards.filter((c) => c.unit !== undefined && unitFilter.includes(c.unit)) : deck.cards
    const scoped = levelFilter ? inUnits.filter((c) => cardLevel(c) === levelFilter) : inUnits
    if (mode === 'due') pool = scoped.filter((c) => isDue(c, now))
    else if (mode === 'wrong') pool = deck.cards.filter((c) => c.lapses > 0)
    else pool = deck.cards

    setOrder(shuffle(pool))
    setIndex(0)
    setRevealed(false)
    setPicked(null)
    setFinished(false)
    setSessionStats({ seen: 0, correct: 0 })
    startedAt.current = Date.now()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId, mode, unitKey, levelFilter])

  const current = order[index] ?? null

  const advance = useCallback((correct: boolean) => {
    if (!current) return
    const elapsed = Date.now() - startedAt.current
    void window.amex.reviewCard(current.id, correct, elapsed)
    void onChanged()

    setSessionStats((s) => ({ seen: s.seen + 1, correct: s.correct + (correct ? 1 : 0) }))
    setRevealed(false)
    setPicked(null)
    startedAt.current = Date.now()
    setIndex((i) => i + 1)
  }, [current, onChanged])

  /* Keyboard shortcuts. */
  useEffect(() => {
    if (!current || finished) return

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return

      if (current.type === 'mcq' && !revealed) {
        const n = Number(e.key)
        if (n >= 1 && n <= (current.options?.length ?? 0)) {
          e.preventDefault()
          setPicked(n - 1)
        }
        return
      }

      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        if (!revealed) setRevealed(true)
        else advance(true)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        advance(true)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        advance(false)
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [current, revealed, advance, finished])

  if (allDecks.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-8 py-8">
        <EmptyState
          icon={<BookOpen className="h-7 w-7" />}
          title="Nothing to study yet"
          description="Import a textbook and generate cards first."
        />
      </div>
    )
  }

  if (!deck) {
    return (
      <div className="mx-auto max-w-3xl px-8 py-8">
        <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">Study</h1>
        <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
          Choose a deck to start a session.
        </p>
        <div className="mt-6 space-y-2">
          {allDecks.map((d) => (
            <OptionBar
              key={d.id}
              title={d.title}
              meta={`${d.cards.length} cards · ${d.cards.filter((c) => isDue(c)).length} due`}
              onClick={() => onPickDeck(d.id)}
            />
          ))}
        </div>
      </div>
    )
  }

  const scopedCards = (unitFilter
    ? deck.cards.filter((c) => c.unit !== undefined && unitFilter.includes(c.unit))
    : deck.cards
  ).filter((c) => !levelFilter || cardLevel(c) === levelFilter)
  const dueNow = scopedCards.filter((c) => isDue(c)).length
  const accuracy =
    sessionStats.seen > 0 ? Math.round((sessionStats.correct / sessionStats.seen) * 100) : 0

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col px-8 py-8">
      {/* Header */}
      <header className="mb-5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight text-ink dark:text-ink-dark">
            {deck.title}
          </h1>
          <p className="text-xs text-ink-muted dark:text-ink-dark-muted">
            {sessionStats.seen} studied this session
            {sessionStats.seen > 0 && ` · ${accuracy}% correct`}
          </p>
        </div>
        <select
          value={allDecks.find((d) => d.id === deck.id)?.id ?? ''}
          onChange={(e) => onPickDeck(e.target.value)}
          className="max-w-[200px] rounded-lg border border-border bg-surface-raised px-2.5 py-1.5 text-sm outline-none dark:border-border-dark dark:bg-surface-dark-raised"
        >
          {allDecks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>
      </header>

      {(unitFilter || levelFilter) && (
        <p className="-mt-3 mb-4 text-[12px] text-brand-600 dark:text-brand-300">
          {unitFilter && `Studying ${unitFilter.length} selected unit${unitFilter.length === 1 ? '' : 's'}`}
          {unitFilter && levelFilter && ' · '}
          {levelFilter && `${LEVEL_INFO[levelFilter].label} level`}
        </p>
      )}

      {/* Mode tabs */}
      <div className="mb-5 flex gap-1 rounded-xl bg-surface p-1 dark:bg-surface-dark-raised">
        {(
          [
            ['due', `Due (${dueNow})`],
            ['all', `All (${scopedCards.length})`],
            ['wrong', `Struggled (${scopedCards.filter((c) => c.lapses > 0).length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setMode(id)}
            className={cn(
              'flex-1 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors',
              mode === id
                ? 'bg-surface-raised text-ink shadow-card dark:bg-surface-dark dark:text-ink-dark'
                : 'text-ink-muted hover:text-ink dark:text-ink-dark-muted dark:hover:text-ink-dark',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Session progress */}
      {order.length > 0 && !finished && (
        <ProgressBar value={index / order.length} className="mb-5" />
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        {finished || order.length === 0 ? (
          <SessionComplete
            stats={sessionStats}
            mode={mode}
            dueRemaining={dueNow}
            onRestart={() => {
              setIndex(0)
              setFinished(false)
              setRevealed(false)
            }}
            onSwitchMode={setMode}
          />
        ) : (
          current && (
            <div className="pt-2">
              <StudyCard
                card={current}
                revealed={revealed}
                picked={picked}
                onReveal={() => setRevealed(true)}
                onPick={setPicked}
              />

              <div className="mt-6">
                {current.type === 'mcq' && !revealed ? (
                  <Button
                    size="lg"
                    className="w-full"
                    disabled={picked === null}
                    onClick={() => setRevealed(true)}
                  >
                    {picked === null ? 'Select an answer' : 'Check answer'}
                  </Button>
                ) : (
                  <div className="flex gap-3">
                    <Button
                      variant="outline"
                      size="lg"
                      className="flex-1"
                      onClick={() => advance(false)}
                      icon={<X className="h-4 w-4 text-danger" />}
                    >
                      Again
                    </Button>
                    <Button
                      size="lg"
                      className="flex-[2]"
                      onClick={() => advance(true)}
                      icon={<Check className="h-4 w-4" />}
                    >
                      Got it right
                    </Button>
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between text-[11px] text-ink-faint dark:text-ink-dark-faint">
                <span>
                  Card {index + 1} of {order.length}
                  {current.sourcePage && ` · page ${current.sourcePage}`}
                </span>
                <span className="inline-flex items-center gap-2">
                  <RotateCcw className="h-3 w-3" />
                  {dueLabel(current)}
                </span>
              </div>

              <p className="mt-4 text-center text-[11px] text-ink-faint dark:text-ink-dark-faint">
                <kbd className="rounded border border-border px-1 dark:border-border-dark">Space</kbd> reveal
                {' · '}
                <kbd className="rounded border border-border px-1 dark:border-border-dark">←</kbd> again
                {' · '}
                <kbd className="rounded border border-border px-1 dark:border-border-dark">→</kbd> correct
                {current.type === 'mcq' && ' · 1–4 to pick'}
              </p>
            </div>
          )
        )}
      </div>
    </div>
  )
}

/* --------------------------------- Card ---------------------------------- */

const TYPE_LABEL: Record<Card['type'], string> = {
  flashcard: 'Flashcard',
  mcq: 'Multiple choice',
  truefalse: 'True / False',
  shortanswer: 'Short answer',
  fillblank: 'Fill in the blank',
}

function StudyCard({
  card,
  revealed,
  picked,
  onReveal,
  onPick,
}: {
  card: Card
  revealed: boolean
  picked: number | null
  onReveal: () => void
  onPick: (i: number) => void
}) {
  if (card.type === 'mcq') {
    return <McqCard card={card} revealed={revealed} picked={picked} onPick={onPick} />
  }

  // Everything else is a front/back flip.
  return (
    <div className="[perspective:1600px]">
      <motion.div
        className="relative min-h-[300px] w-full cursor-pointer [transform-style:preserve-3d]"
        onClick={onReveal}
        animate={{ rotateY: revealed ? 180 : 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Front */}
        <div className="card-surface absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center [backface-visibility:hidden]">
          <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
            {TYPE_LABEL[card.type]}
          </span>
          <p className="text-lg font-medium leading-relaxed text-ink dark:text-ink-dark">
            {card.front}
          </p>
          <span className="text-xs text-ink-faint dark:text-ink-dark-faint">
            Click or press Space to reveal
          </span>
        </div>

        {/* Back */}
        <div className="card-surface absolute inset-0 flex flex-col items-center justify-center gap-4 p-8 text-center [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <span className="rounded-full bg-success/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-success-dark dark:text-success">
            Answer
          </span>
          <p className="text-lg font-semibold leading-relaxed text-ink dark:text-ink-dark">
            {card.back}
          </p>
          {card.explanation && (
            <p className="flex max-w-md items-start gap-2 rounded-xl bg-surface px-3 py-2 text-left text-sm text-ink-muted dark:bg-surface-dark-raised dark:text-ink-dark-muted">
              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
              {card.explanation}
            </p>
          )}
        </div>
      </motion.div>
    </div>
  )
}

function McqCard({
  card,
  revealed,
  picked,
  onPick,
}: {
  card: Card
  revealed: boolean
  picked: number | null
  onPick: (i: number) => void
}) {
  return (
    <div className="space-y-3">
      <div className="card-surface p-6">
        <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
          {TYPE_LABEL.mcq}
        </span>
        <p className="mt-3 text-base font-medium leading-relaxed text-ink dark:text-ink-dark">
          {card.front}
        </p>
      </div>

      <div className="grid gap-2.5">
        {(card.options ?? []).map((opt, i) => {
          const isCorrect = i === card.correctIndex
          const isPicked = i === picked

          let tone = 'border-border hover:border-brand-400 dark:border-border-dark'
          if (revealed && isCorrect) {
            tone = 'border-success bg-success/10 text-success-dark dark:text-success'
          } else if (revealed && isPicked) {
            tone = 'border-danger bg-danger/10 text-danger'
          } else if (!revealed && isPicked) {
            tone = 'border-brand-500 bg-brand-50 dark:bg-brand-500/15'
          }

          return (
            <motion.button
              key={i}
              whileTap={{ scale: 0.985 }}
              onClick={() => !revealed && onPick(i)}
              disabled={revealed}
              className={cn(
                'flex items-center gap-3 rounded-2xl border-2 border-border bg-surface-raised p-3.5 text-left text-sm shadow-clay  transition-all duration-200 dark:border-border-dark dark:bg-surface-dark-raised',
                !revealed && 'hover:-translate-y-0.5 hover:shadow-lift active:translate-y-0.5 active:shadow-clay-press',
                tone,
                revealed && isCorrect && 'ring-1 ring-success/40',
                revealed && isPicked && !isCorrect && 'ring-1 ring-danger/40',
              )}
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-surface text-[11px] font-semibold text-ink-muted shadow-clay dark:bg-surface-dark dark:text-ink-dark-muted">
                {String.fromCharCode(65 + i)}
              </span>
              <span className="flex-1">{opt}</span>
              {revealed && isCorrect && <Check className="h-4 w-4 shrink-0 text-success" />}
              {revealed && isPicked && !isCorrect && <X className="h-4 w-4 shrink-0 text-danger" />}
            </motion.button>
          )
        })}
      </div>

      <AnimatePresence>
        {revealed && card.explanation && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-start gap-2 rounded-xl bg-surface px-4 py-3 text-sm text-ink-muted dark:bg-surface-dark-raised dark:text-ink-dark-muted"
          >
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            {card.explanation}
          </motion.div>
        )}
      </AnimatePresence>

      {revealed && card.options && picked !== card.correctIndex && (
        <WorkedSolution cardId={card.id} />
      )}
    </div>
  )
}

/* ------------------------------ Completion ------------------------------- */

function SessionComplete({
  stats,
  mode,
  dueRemaining,
  onRestart,
  onSwitchMode,
}: {
  stats: { seen: number; correct: number }
  mode: Mode
  dueRemaining: number
  onRestart: () => void
  onSwitchMode: (m: Mode) => void
}) {
  const pct = stats.seen > 0 ? Math.round((stats.correct / stats.seen) * 100) : 0

  const headline =
    stats.seen === 0
      ? mode === 'due'
        ? 'All caught up'
        : 'Nothing in this filter'
      : pct >= 90
        ? 'Excellent work'
        : pct >= 70
          ? 'Good session'
          : 'Keep at it'

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className="card-surface mx-auto max-w-md p-8 text-center"
    >
      <BookOpen className="mx-auto h-8 w-8 text-ink-faint" />
      <h2 className="mt-4 text-xl font-semibold text-ink dark:text-ink-dark">{headline}</h2>

      {stats.seen > 0 && (
        <>
          <p className="mt-1.5 text-sm text-ink-muted dark:text-ink-dark-muted">
            {stats.correct} of {stats.seen} correct · {pct}%
          </p>
          <ProgressBar value={pct / 100} className="mt-4" />
        </>
      )}

      {mode === 'due' && dueRemaining === 0 && (
        <Banner tone="success" className="mt-5">
          No cards are due right now. Come back later or study everything.
        </Banner>
      )}

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {mode !== 'all' && (
          <Button variant="outline" onClick={() => onSwitchMode('all')}>
            Study everything
          </Button>
        )}
        {stats.seen > 0 && (
          <Button onClick={onRestart} icon={<Shuffle className="h-4 w-4" />}>
            Go again
          </Button>
        )}
      </div>

      <button
        onClick={() => onSwitchMode('due')}
        className="mt-4 inline-flex items-center gap-1 text-xs text-ink-faint transition-colors hover:text-ink dark:hover:text-ink-dark"
      >
        <ChevronLeft className="h-3 w-3" />
        Back to due cards
      </button>
    </motion.div>
  )
}

/** Fisher-Yates. */
function shuffle<T>(arr: T[]): T[] {
  const out = arr.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
