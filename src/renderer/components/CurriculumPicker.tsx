import { Select } from './Select'
import { useMemo } from 'react'
import type { Deck, Unit } from '@shared/types'
import { cn } from '../lib/cn'

/** Builds a note's starting text from a sub-topic's summary, key points and details. */
export function curriculumNoteBody(unit: Unit): string {
  const parts: string[] = []
  if (unit.summary) parts.push(unit.summary)
  if (unit.keyPoints.length) parts.push('Key points\n' + unit.keyPoints.map((k) => `• ${k}`).join('\n'))
  for (const d of unit.details ?? []) parts.push(`${d.heading}\n${d.body}`)
  return parts.join('\n\n')
}

/** The sub-topics of a deck, in book order. */
export function subtopicsOf(deck: Deck | null): Unit[] {
  return deck ? deck.units.filter((u) => u.subtopicKey) : []
}

/**
 * Grade → subject → sub-topic bar. Controlled by the parent, which also uses the
 * selection to decide what the side list shows.
 */
export function CurriculumPicker({
  decks,
  grade,
  deckId,
  onGrade,
  onDeck,
  onPick,
}: {
  decks: Deck[]
  grade: number | null
  deckId: string | null
  onGrade: (grade: number | null) => void
  onDeck: (deckId: string | null) => void
  onPick: (title: string, body: string) => void
}) {
  const grades = useMemo(
    () => [...new Set([10, 11, 12, ...decks.flatMap((d) => (d.grade != null ? [d.grade] : []))])].sort((a, b) => a - b),
    [decks],
  )
  const subjects = useMemo(() => decks.filter((d) => d.grade === grade), [decks, grade])
  const deck = subjects.find((d) => d.id === deckId) ?? null
  const subtopics = useMemo(() => subtopicsOf(deck), [deck])

  const segment = (active: boolean) =>
    cn(
      'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
      active
        ? 'bg-brand-600 text-white shadow-sm'
        : 'text-ink-muted hover:bg-surface-raised hover:text-ink dark:text-ink-dark-muted dark:hover:text-ink-dark',
    )

  return (
    <div className="card-surface grid gap-4 p-4 md:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.3fr)] md:items-start">
      <div>
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Grade</div>
        <div className="inline-flex gap-1 rounded-xl bg-surface-raised p-1 dark:bg-surface-dark-raised">
          {grades.map((g) => (
            <button
              key={g}
              onClick={() => {
                onGrade(grade === g ? null : g)
                onDeck(null)
              }}
              className={segment(grade === g)}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className="min-w-0">
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Subject</div>
        {grade == null ? (
          <p className="py-1.5 text-xs text-ink-faint">Choose a grade first.</p>
        ) : subjects.length === 0 ? (
          <p className="py-1.5 text-xs text-ink-faint">No subjects for Grade {grade} yet.</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {subjects.map((d) => (
              <button
                key={d.id}
                onClick={() => onDeck(deckId === d.id ? null : d.id)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  deckId === d.id
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-border text-ink hover:border-brand-400 dark:border-border-dark dark:text-ink-dark',
                )}
              >
                {d.subject ?? d.title}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="min-w-0">
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Sub-topic</div>
        <Select
          disabled={!deck}
          ariaLabel="Sub-topic"
          value=""
          placeholder={!deck ? 'Pick a subject' : subtopics.length ? 'Choose a sub-topic…' : 'No sub-topics yet'}
          onChange={(v) => {
            const u = subtopics.find((x) => x.subtopicKey === v)
            if (u) onPick(u.name, curriculumNoteBody(u))
          }}
          options={subtopics.map((u) => ({ value: u.subtopicKey ?? u.name, label: u.name }))}
        />
      </div>
    </div>
  )
}
