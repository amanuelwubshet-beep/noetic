import { OptionBar } from './OptionBar'
import { useMemo } from 'react'
import { ChevronLeft } from 'lucide-react'

import type { Deck, Unit } from '@shared/types'

/**
 * Lists the units of a subject. Clicking a unit opens the level picker for it.
 */
export function UnitPicker({
  deck,
  onPickUnit,
  onBack,
}: {
  deck: Deck
  onPickUnit: (unit: Unit & { number: number }) => void
  onBack: () => void
}) {
  // Units with a number are the ones questions can be linked to.
  const units = useMemo(
    () => deck.units.filter((u): u is Unit & { number: number } => u.number !== null),
    [deck.units],
  )
  const countFor = (num: number) => deck.cards.filter((c) => c.unit === num).length

  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink dark:text-ink-dark-muted dark:hover:text-ink-dark"
      >
        <ChevronLeft className="h-4 w-4" /> Subjects
      </button>

      <header className="mb-6">
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-500">Choose a unit</div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">{deck.title}</h1>
        <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
          Click a unit, then choose how hard you want it.
        </p>
      </header>

      {units.length === 0 ? (
        <p className="text-sm text-ink-faint">This subject has no units yet.</p>
      ) : (
        <div className="space-y-2">
          {units.map((u) => {
            const count = countFor(u.number)
            const pages = u.pageStart && u.pageEnd ? `Pages ${u.pageStart}–${u.pageEnd} · ` : ''
            return (
              <OptionBar
                key={u.number}
                title={u.name}
                meta={`${pages}${count} question${count === 1 ? '' : 's'}`}
                onClick={() => onPickUnit(u)}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
