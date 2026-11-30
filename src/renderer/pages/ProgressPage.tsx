import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  BarChart3,
  CheckCircle2,
  Flame,
  Target,
  TrendingUp,
} from 'lucide-react'

import { ProgressRing, SemiCircleStat, Stat } from '../components/Progress'
import { EmptyState, Banner } from '../components/Banner'
import { mastery } from '@shared/sm2'
import type { ActivityStat, Card, Deck, ReviewState } from '@shared/types'

const TYPE_LABEL: Record<Card['type'], string> = {
  flashcard: 'Flashcards',
  mcq: 'Multiple choice',
  truefalse: 'True / False',
  shortanswer: 'Short answer',
  fillblank: 'Fill in blank',
}

const TYPE_COLOR: Record<Card['type'], string> = {
  flashcard: 'bg-brand-500',
  mcq: 'bg-violet-500',
  truefalse: 'bg-sky-500',
  shortanswer: 'bg-emerald-500',
  fillblank: 'bg-amber-500',
}

/** Accuracy can never legitimately exceed 100%; guard against bad data. */
function clampPct(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)))
}

export function ProgressPage({
  decks,
  progress,
  activityStat = 'semicircle',
}: {
  decks: Deck[]
  progress: Record<string, ReviewState>
  /** How to draw the study-activity stat. Defaults to semi-circle. */
  activityStat?: ActivityStat
}) {
  const [reviews, setReviews] = useState<Awaited<ReturnType<typeof window.amex.getReviews>>>([])
  const [range, setRange] = useState<7 | 30 | 90>(30)

  useEffect(() => {
    void window.amex.getReviews().then(setReviews)
  }, [progress])

  /* ------------------------------ totals -------------------------------- */

  const allCards = useMemo(() => decks.flatMap((d) => d.cards), [decks])

  const totals = useMemo(() => {
    let reviews = 0
    let correct = 0
    let due = 0
    let mastered = 0
    const now = new Date()

    for (const card of allCards) {
      const p = progress[card.id]
      if (p) {
        reviews += p.reviews
        correct += p.correct
      }
      if (new Date(card.due).getTime() <= now.getTime()) due++
      if (mastery(card) >= 0.6) mastered++
    }

    return {
      reviews,
      accuracy: reviews > 0 ? clampPct((correct / reviews) * 100) : 0,
      due,
      mastered,
      total: allCards.length,
    }
  }, [allCards, progress])

  /* ------------------------------ streak -------------------------------- */

  const { streak, daily } = useMemo(() => {
    const cutoff = Date.now() - range * 86_400_000
    const inRange = reviews.filter((r) => new Date(r.at).getTime() >= cutoff)

    const byDay = new Map<string, number>()
    for (const r of inRange) {
      const day = r.at.slice(0, 10)
      byDay.set(day, (byDay.get(day) ?? 0) + 1)
    }

    // Consecutive days ending today or yesterday.
    let streak = 0
    const cursor = new Date()
    cursor.setHours(0, 0, 0, 0)
    const today = cursor.toISOString().slice(0, 10)
    if (!byDay.has(today)) cursor.setDate(cursor.getDate() - 1)

    for (;;) {
      const key = cursor.toISOString().slice(0, 10)
      if (!byDay.has(key)) break
      streak++
      cursor.setDate(cursor.getDate() - 1)
    }

    return { streak, daily: byDay }
  }, [reviews, range])

  /* --------------------------- card breakdown --------------------------- */

  const byType = useMemo(() => {
    const map = new Map<Card['type'], { count: number; correct: number; reviews: number }>()
    for (const card of allCards) {
      const entry = map.get(card.type) ?? { count: 0, correct: 0, reviews: 0 }
      entry.count++
      const p = progress[card.id]
      if (p) {
        entry.reviews += p.reviews
        entry.correct += p.correct
      }
      map.set(card.type, entry)
    }
    return Array.from(map.entries())
      .map(([type, v]) => ({ type, ...v }))
      .sort((a, b) => b.count - a.count)
  }, [allCards, progress])

  if (decks.length === 0 || allCards.length === 0) {
    return (
      <div className="mx-auto max-w-6xl px-8 py-8">
        <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">Progress</h1>
        <div className="mt-6">
          <EmptyState
            icon={<BarChart3 className="h-7 w-7" />}
            title="No data yet"
            description="Generate a deck and study a few cards — your accuracy, streaks and mastery will show up here."
          />
        </div>
      </div>
    )
  }

  /* ------------------------------ activity ------------------------------ */

  const activeDays = daily.size
  const totalInRange = Array.from(daily.values()).reduce((s, n) => s + n, 0)
  const consistency = clampPct((activeDays / Math.max(1, range)) * 100)

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">Progress</h1>
        <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
          How your study is going across every deck.
        </p>
      </header>

      {/* Headline stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Total reviews"
          value={totals.reviews.toLocaleString()}
          hint={`${totals.total} cards across ${decks.length} deck${decks.length === 1 ? '' : 's'}`}
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <Stat
          label="Accuracy"
          value={`${totals.accuracy}%`}
          hint={totals.reviews > 0 ? 'Across all answers' : 'No answers yet'}
          icon={<Target className="h-5 w-5" />}
        />
        <Stat
          label="Current streak"
          value={`${streak} day${streak === 1 ? '' : 's'}`}
          hint={streak > 0 ? 'Keep it going' : 'Study today to start one'}
          icon={<Flame className="h-5 w-5" />}
        />
        <Stat
          label="Mastered"
          value={totals.mastered}
          hint={`${Math.round((totals.mastered / Math.max(1, totals.total)) * 100)}% of all cards`}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
      </div>

      {/* Activity */}
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <section className="card-surface p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink dark:text-ink-dark">Study activity</h2>
            <div className="flex gap-1 rounded-lg bg-surface p-0.5 dark:bg-surface-dark-raised">
              {([7, 30, 90] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setRange(d)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    range === d
                      ? 'bg-surface-raised text-ink shadow-card dark:bg-surface-dark dark:text-ink-dark'
                      : 'text-ink-muted hover:text-ink dark:text-ink-dark-muted dark:hover:text-ink-dark'
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>
          </div>

          {daily.size === 0 ? (
            <div className="py-10 text-center text-sm text-ink-muted dark:text-ink-dark-muted">
              No reviews in the last {range} days.
            </div>
          ) : activityStat === 'graph' ? (
            <ActivityChart
              daily={daily}
              range={range}
              maxDay={Math.max(1, ...Array.from(daily.values()))}
            />
          ) : (
            <div className="flex justify-center py-2">
              <SemiCircleStat
                label="Consistency"
                value={`${consistency}%`}
                pct={consistency / 100}
                hint={`${totalInRange} review${totalInRange === 1 ? '' : 's'} · ${activeDays} active day${activeDays === 1 ? '' : 's'} in ${range}d`}
              />
            </div>
          )}
        </section>

        <section className="card-surface p-5">
          <h2 className="mb-4 text-sm font-semibold text-ink dark:text-ink-dark">
            Cards due now
          </h2>
          <div className="mb-4 flex items-center gap-4">
            <ProgressRing value={totals.due / Math.max(1, totals.total)} size={72} stroke={7}>
              <span className="text-lg font-semibold tabular-nums text-ink dark:text-ink-dark">
                {totals.due}
              </span>
            </ProgressRing>
            <div className="text-xs text-ink-muted dark:text-ink-dark-muted">
              due of {totals.total} card{totals.total === 1 ? '' : 's'}
            </div>
          </div>
          <div className="space-y-2">
            {decks
              .map((d) => ({
                deck: d,
                due: d.cards.filter((c) => new Date(c.due).getTime() <= Date.now()).length,
              }))
              .sort((a, b) => b.due - a.due)
              .slice(0, 6)
              .map(({ deck, due }) => (
                <div key={deck.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate text-ink-muted dark:text-ink-dark-muted">{deck.title}</span>
                  <span className="shrink-0 font-semibold tabular-nums text-ink dark:text-ink-dark">
                    {due}
                  </span>
                </div>
              ))}
          </div>
        </section>
      </div>

      {/* Per-deck mastery */}
      <section className="card-surface mt-6 p-5">
        <h2 className="mb-4 text-sm font-semibold text-ink dark:text-ink-dark">Deck mastery</h2>
        <div className="space-y-4">
          {decks.map((deck) => {
            const avg =
              deck.cards.length > 0
                ? deck.cards.reduce((s, c) => s + mastery(c), 0) / deck.cards.length
                : 0
            return (
              <div key={deck.id} className="flex items-center gap-3">
                <ProgressRing value={avg} size={48} stroke={5}>
                  <span className="text-[10px] font-semibold tabular-nums text-ink dark:text-ink-dark">
                    {Math.round(avg * 100)}%
                  </span>
                </ProgressRing>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-ink dark:text-ink-dark">{deck.title}</div>
                  <div className="text-xs text-ink-muted dark:text-ink-dark-muted">
                    {deck.cards.length} card{deck.cards.length === 1 ? '' : 's'}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Card type breakdown */}
      {byType.length > 0 && (
        <section className="card-surface mt-6 p-5">
          <h2 className="mb-4 text-sm font-semibold text-ink dark:text-ink-dark">
            Performance by card type
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {byType.map(({ type, count, correct, reviews: n }) => {
              const acc = n > 0 ? clampPct((correct / n) * 100) : null
              return (
                <div key={type} className="flex items-center gap-4 rounded-xl bg-surface p-4 dark:bg-surface-dark-raised">
                  <ProgressRing value={(acc ?? 0) / 100} size={56} stroke={5}>
                    <span className="text-[11px] font-semibold tabular-nums text-ink dark:text-ink-dark">
                      {acc === null ? '–' : `${acc}%`}
                    </span>
                  </ProgressRing>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TYPE_COLOR[type]}`} />
                      <span className="text-sm font-medium text-ink dark:text-ink-dark">
                        {TYPE_LABEL[type]}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-ink-muted dark:text-ink-dark-muted">
                      {count} card{count === 1 ? '' : 's'}
                      {' · '}
                      {acc === null
                        ? 'Not studied yet'
                        : `${acc}% correct over ${n} review${n === 1 ? '' : 's'}`}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <Banner tone="info" className="mt-6" title="Spaced repetition">
        Cards are scheduled with the SM-2 algorithm. Answer honestly — marking a card
        &ldquo;Got it right&rdquo; when you guessed just delays when you&rsquo;ll see it again.
      </Banner>
    </div>
  )
}


function ActivityChart({
  daily,
  range,
  maxDay,
}: {
  daily: Map<string, number>
  range: number
  maxDay: number
}) {
  const days = useMemo(() => {
    const out: { key: string; label: string; count: number }[] = []
    const cursor = new Date()
    cursor.setHours(0, 0, 0, 0)
    for (let i = range - 1; i >= 0; i--) {
      const d = new Date(cursor)
      d.setDate(d.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      out.push({
        key,
        label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        count: daily.get(key) ?? 0,
      })
    }
    return out
  }, [daily, range])

  const showEvery = Math.ceil(days.length / 10)

  return (
    <div>
      <div className="flex h-32 items-end gap-[3px]">
        {days.map((d, i) => (
          // h-full is required: the bar's percentage height resolves against
          // this wrapper, and a flex child would otherwise size to auto = 0.
          <div
            key={d.key}
            className="group relative h-full flex-1"
            title={`${d.label}: ${d.count} review${d.count === 1 ? '' : 's'}`}
          >
            <motion.div
              initial={{ height: 0 }}
              animate={{ height: d.count > 0 ? `${Math.max(6, (d.count / maxDay) * 100)}%` : '2px' }}
              transition={{ duration: 0.4, delay: Math.min(i * 0.01, 0.3) }}
              className={`absolute bottom-0 w-full rounded-t-sm transition-colors ${
                d.count > 0
                  ? 'group-hover:brightness-110 bg-brand-500'
                  : 'bg-border dark:bg-border-dark'
              }`}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-ink-faint dark:text-ink-dark-faint">
        {days.filter((_, i) => i % showEvery === 0).map((d) => (
          <span key={d.key}>{d.label}</span>
        ))}
      </div>
    </div>
  )
}
