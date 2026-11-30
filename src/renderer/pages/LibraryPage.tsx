import type { ReactNode } from 'react'
import { FileText, Sparkles } from 'lucide-react'

import { Button } from '../components/Button'
import { EmptyState } from '../components/Banner'
import { formatCount } from '../lib/cn'
import type { Deck } from '@shared/types'

export function LibraryPage({
  decks,
  onImport,
  bookPanel,
}: {
  decks: Deck[]
  onImport: () => void
  /** Curriculum subjects, grouped by grade. */
  bookPanel: ReactNode
}) {
  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">Your Library</h1>
          <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
            {decks.length === 0
              ? 'Import a PDF to get started.'
              : `${formatCount(decks.length, 'deck')} · ${formatCount(
                  decks.reduce((n, d) => n + d.cards.length, 0),
                  'card',
                )}`}
          </p>
        </div>
        <Button onClick={onImport} icon={<Sparkles className="h-4 w-4" />}>
          Import PDF
        </Button>
      </header>

      <div className="mx-auto max-w-3xl space-y-4">
        {bookPanel}

        {decks.length === 0 && (
          <EmptyState
            icon={<FileText className="h-7 w-7" />}
            title="No decks yet"
            description="Import a PDF and Noetic will turn its chapters into flashcards and practice questions you can study offline."
            action={
              <Button size="lg" onClick={onImport} icon={<Sparkles className="h-4 w-4" />}>
                Import your first PDF
              </Button>
            }
          />
        )}
      </div>
    </div>
  )
}
