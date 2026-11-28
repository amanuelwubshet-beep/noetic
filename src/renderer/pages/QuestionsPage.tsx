import { useState } from 'react'
import { MessageCircle, Send } from 'lucide-react'
import { cleanAnswer } from '@shared/cleanText'

interface Exchange {
  question: string
  answer: string
  ok: boolean
}

/** Ask the AI provider set up in Settings anything about your studies. */
export function QuestionsPage() {
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [history, setHistory] = useState<Exchange[]>([])

  async function ask() {
    const question = draft.trim()
    if (!question || busy) return
    setBusy(true)
    const result = await window.amex.askQuestion(question)
    setHistory((h) => [{ question, answer: cleanAnswer(result.text), ok: result.ok }, ...h])
    setDraft('')
    setBusy(false)
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-6 py-6 text-ink dark:text-ink-dark">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Questions</h1>
        <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
          Ask the AI you set up in Settings. Answers are for studying, so check them against your textbook.
        </p>
      </div>

      <div className="card-surface p-4">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void ask()
            }
          }}
          rows={3}
          placeholder="Ask anything, e.g. Why does ice float on water?"
          className="w-full resize-none rounded-2xl bg-surface p-3 text-[15px] outline-none placeholder:text-ink-faint dark:bg-surface-dark"
        />
        <div className="mt-3 flex justify-end">
          <button
            onClick={() => void ask()}
            disabled={busy || !draft.trim()}
            className="inline-flex h-11 items-center gap-2 rounded-2xl bg-brand-500 px-5 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Send className="h-4 w-4" /> {busy ? 'Thinking…' : 'Ask'}
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {history.length === 0 && (
          <div className="card-surface flex items-center gap-3 p-5 text-sm text-ink-muted dark:text-ink-dark-muted">
            <MessageCircle className="h-5 w-5" /> Your questions and answers will appear here.
          </div>
        )}
        {history.map((ex, i) => (
          <div key={i} className="card-surface space-y-3 p-5">
            <div className="text-sm font-semibold">{ex.question}</div>
            <div className={ex.ok ? 'whitespace-pre-wrap text-[15px] leading-relaxed' : 'text-sm text-danger'}>
              {ex.answer}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
