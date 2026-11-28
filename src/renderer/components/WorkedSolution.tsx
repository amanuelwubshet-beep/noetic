import { useEffect, useState } from 'react'
import { Lightbulb } from 'lucide-react'

import { Swirling } from './Swirling'

type State =
  | { status: 'loading' }
  | { status: 'ready'; text: string }
  | { status: 'error'; text: string }

/**
 * "How it is done": the worked solution for a question answered wrongly.
 * Loads once per question; the main process saves the text on the card.
 */
export function WorkedSolution({ cardId }: { cardId: string }) {
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading' })
    window.amex
      .explainCard(cardId)
      .then((r) => {
        if (cancelled) return
        setState(r.ok ? { status: 'ready', text: r.text } : { status: 'error', text: r.text })
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error', text: 'The solution could not be loaded.' })
      })
    return () => {
      cancelled = true
    }
  }, [cardId])

  return (
    <div className="mt-3 rounded-xl border border-border bg-surface-raised p-3.5 dark:border-border-dark dark:bg-surface-dark-raised">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint dark:text-ink-dark-faint">
        <Lightbulb className="h-3.5 w-3.5 text-warning" />
        How it is done
      </div>

      {state.status === 'loading' && <Swirling className="h-5 w-5 text-brand-500" />}

      {state.status === 'ready' && (
        <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink-muted dark:text-ink-dark-muted">
          {state.text}
        </p>
      )}

      {state.status === 'error' && (
        <p className="text-[13px] text-ink-faint dark:text-ink-dark-faint">{state.text}</p>
      )}
    </div>
  )
}
