import { useEffect, useRef, useState } from 'react'
import type { Card, Deck } from '@shared/types'

interface Verdict {
  correct: boolean
  feedback: string
  explanation: string | null
}

/** Type your own answer to each card; the AI checks it and shows the explanation when you are wrong. */
export function PracticeRunner() {
  const [decks, setDecks] = useState<Deck[]>([])
  const [deckId, setDeckId] = useState('')
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const startedAt = useRef(Date.now())

  useEffect(() => {
    void window.amex.getDecks().then((list) => {
      const usable = list.filter((d) => d.cards.length > 0)
      setDecks(usable)
      if (usable.length && !deckId) setDeckId(usable[0].id)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const deck = decks.find((d) => d.id === deckId) ?? null
  const card: Card | null = deck ? deck.cards[index] ?? null : null

  function pick(id: string) {
    setDeckId(id)
    setIndex(0)
    setAnswer('')
    setVerdict(null)
    setMessage('')
  }

  async function check() {
    if (!card || !answer.trim() || busy) return
    setBusy(true)
    setMessage('')
    try {
      if (!window.amex.checkPracticeAnswer) throw new Error('Answer checking is not available in this build.')
      const result = await window.amex.checkPracticeAnswer({
        card: { front: card.front, back: card.back, options: card.options, explanation: card.explanation },
        answer,
      })
      if (!result.ok) throw new Error(result.text)
      const parsed = JSON.parse(result.text) as Verdict
      setVerdict(parsed)
      // Record the result the same way Study does, so the card's review schedule updates.
      if (card.id && window.amex.reviewCard) {
        await window.amex.reviewCard(card.id, parsed.correct, Date.now() - startedAt.current)
      }
    } catch (e) {
      setMessage(String((e as Error)?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  function next() {
    startedAt.current = Date.now()
    setIndex((i) => (deck && i + 1 < deck.cards.length ? i + 1 : 0))
    setAnswer('')
    setVerdict(null)
    setMessage('')
  }

  if (decks.length === 0) {
    return (
      <div className="card-surface p-5 text-sm text-ink-muted dark:text-ink-dark-muted">
        Make a deck above, then practise it here by typing your answers.
      </div>
    )
  }

  return (
    <div className="card-surface space-y-4 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="text-sm font-semibold text-ink dark:text-ink-dark">Type your answers</div>
        <select
          value={deckId}
          onChange={(e) => pick(e.target.value)}
          className="ml-auto max-w-full rounded-lg bg-surface px-2 py-1 text-sm dark:bg-surface-dark"
        >
          {decks.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title} ({d.cards.length})
            </option>
          ))}
        </select>
      </div>

      {card && (
        <>
          <div className="text-xs text-ink-muted dark:text-ink-dark-muted">
            Question {index + 1} of {deck?.cards.length}
          </div>
          <div className="whitespace-pre-wrap text-[15px] font-medium text-ink dark:text-ink-dark">{card.front}</div>
          {card.options && card.options.length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted dark:text-ink-dark-muted">
              {card.options.map((o, i) => (
                <li key={i}>{o}</li>
              ))}
            </ul>
          )}

          {!verdict && (
            <>
              <textarea
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                rows={3}
                placeholder="Write your answer…"
                className="w-full resize-none rounded-xl bg-surface p-3 text-sm outline-none dark:bg-surface-dark"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void check()}
                  disabled={busy || !answer.trim()}
                  className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-[#14160c] disabled:opacity-50"
                >
                  {busy ? 'Checking…' : 'Check answer'}
                </button>
              </div>
            </>
          )}

          {verdict && (
            <div className="space-y-3">
              <div className={`text-sm font-semibold ${verdict.correct ? 'text-emerald-600' : 'text-danger'}`}>
                {verdict.correct ? 'Correct' : 'Not quite'}
              </div>
              {verdict.feedback && <p className="text-sm text-ink-muted dark:text-ink-dark-muted">{verdict.feedback}</p>}
              {!verdict.correct && (
                <div className="space-y-2 rounded-xl bg-surface p-3 text-sm dark:bg-surface-dark">
                  <div>
                    <span className="font-semibold">Correct answer: </span>
                    {card.back}
                  </div>
                  {verdict.explanation && (
                    <div>
                      <span className="font-semibold">Why: </span>
                      {verdict.explanation}
                    </div>
                  )}
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={next}
                  className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-[#14160c]"
                >
                  Next question
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {message && <p className="text-sm text-danger">{message}</p>}
    </div>
  )
}
