import { useMemo, useState, type ReactNode } from 'react'
import { ChevronLeft, MousePointerClick, Play, ListChecks } from 'lucide-react'

import { cn } from '../lib/cn'
import { cardLevel, LEVELS, LEVEL_INFO, type Level } from '@shared/levels'
import type { Deck } from '@shared/types'

export type Format = 'questions' | 'interactive'

/**
 * After a unit is clicked: choose how hard it should be, and whether to answer
 * the deck's questions or the interactive exercises (moving objects, graphs).
 */
export function LevelPicker({
  deck,
  unitNumber,
  unitName,
  onStart,
  onBack,
}: {
  deck: Deck
  unitNumber: number
  unitName: string
  onStart: (level: Level, format: Format) => void
  onBack: () => void
}) {
  const [level, setLevel] = useState<Level>('medium')
  const [format, setFormat] = useState<Format>('questions')

  const counts = useMemo(() => {
    const result: Record<Level, number> = { easy: 0, medium: 0, hard: 0 }
    for (const c of deck.cards) {
      if (c.unit === unitNumber) result[cardLevel(c)] += 1
    }
    return result
  }, [deck.cards, unitNumber])

  const questionCount = counts[level]
  const canStart = format === 'interactive' || questionCount > 0

  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink dark:text-ink-dark-muted dark:hover:text-ink-dark"
      >
        <ChevronLeft className="h-4 w-4" /> Units
      </button>

      <header className="mb-6">
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-500">How hard?</div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">{unitName}</h1>
        <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">{deck.title}</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        {LEVELS.map((l) => {
          const on = level === l
          return (
            <button
              key={l}
              type="button"
              aria-pressed={on}
              onClick={() => setLevel(l)}
              className={cn(
                'card-surface flex flex-col gap-1 p-4 text-left transition-colors',
                on && 'border-brand-500 dark:border-brand-400',
              )}
            >
              <span className="text-[15px] font-semibold text-ink dark:text-ink-dark">{LEVEL_INFO[l].label}</span>
              <span className="text-[12px] text-ink-muted dark:text-ink-dark-muted">{LEVEL_INFO[l].blurb}</span>
              <span className="mt-2 text-[12px] text-ink-faint">
                {counts[l]} question{counts[l] === 1 ? '' : 's'}
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <FormatOption
          active={format === 'questions'}
          onClick={() => setFormat('questions')}
          icon={<ListChecks className="h-5 w-5" />}
          title="Questions"
          text="Answer the questions this subject already has for the unit."
        />
        <FormatOption
          active={format === 'interactive'}
          onClick={() => setFormat('interactive')}
          icon={<MousePointerClick className="h-5 w-5" />}
          title="Interactive"
          text="Move objects, plot points on a graph, and set a value to match a motion."
        />
      </div>

      <button
        type="button"
        disabled={!canStart}
        onClick={() => onStart(level, format)}
        className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 px-5 text-[15px] font-semibold text-[#14160c] disabled:opacity-50"
      >
        <Play className="h-4 w-4" />
        {canStart
          ? format === 'interactive'
            ? `Start ${LEVEL_INFO[level].label.toLowerCase()} exercises`
            : `Start ${questionCount} ${LEVEL_INFO[level].label.toLowerCase()} question${questionCount === 1 ? '' : 's'}`
          : `No ${LEVEL_INFO[level].label.toLowerCase()} questions in this unit`}
      </button>
    </div>
  )
}

function FormatOption({
  active,
  onClick,
  icon,
  title,
  text,
}: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  title: string
  text: string
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'card-surface flex items-start gap-3 p-4 text-left transition-colors',
        active && 'border-brand-500 dark:border-brand-400',
      )}
    >
      <span className="mt-0.5 text-brand-600 dark:text-brand-300">{icon}</span>
      <span>
        <span className="block text-[15px] font-semibold text-ink dark:text-ink-dark">{title}</span>
        <span className="block text-[12px] text-ink-muted dark:text-ink-dark-muted">{text}</span>
      </span>
    </button>
  )
}
