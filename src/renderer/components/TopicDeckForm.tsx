import { Select } from './Select'
import { useState } from 'react'

type Difficulty = 'easy' | 'medium' | 'hard'

/** Write a topic or question type; the AI writes practice questions for it at the chosen difficulty. */
export function TopicDeckForm({ onCreated }: { onCreated: () => Promise<void> | void }) {
  const [topic, setTopic] = useState('')
  const [count, setCount] = useState(10)
  const [difficulty, setDifficulty] = useState<Difficulty>('medium')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [ok, setOk] = useState(false)

  async function create() {
    if (!topic.trim() || busy) return
    setBusy(true)
    setMessage('')
    try {
      if (!window.amex.generateTopicDeck) throw new Error('Practice decks are not available in this build.')
      const result = await window.amex.generateTopicDeck({ topic, count, difficulty })
      setOk(result.ok)
      setMessage(result.text)
      if (result.ok) {
        setTopic('')
        await onCreated()
      }
    } catch (e) {
      setOk(false)
      setMessage(String((e as Error)?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card-surface mb-6 space-y-2 p-5">
      <div>
        <div className="text-sm font-semibold text-ink dark:text-ink-dark">Create a practice deck</div>
        <p className="mt-1 text-xs text-ink-muted dark:text-ink-dark-muted">
          Write the topic or the kind of question you want to practise. The AI writes questions for it using the
          provider you set up in Settings.
        </p>
      </div>
      <textarea
        value={topic}
        onChange={(e) => setTopic(e.target.value)}
        rows={2}
        placeholder="e.g. Hard questions on balancing redox equations, or Trick questions on the French Revolution causes"
        className="w-full resize-none rounded-xl bg-surface p-4 text-sm outline-none dark:bg-surface-dark"
      />
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">
          Questions
          <input
            type="number"
            min={1}
            max={30}
            value={count}
            onChange={(e) => setCount(Math.min(30, Math.max(1, Number(e.target.value) || 1)))}
            className="w-20 rounded-lg bg-surface px-2 py-1 dark:bg-surface-dark"
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          Difficulty
          <Select
            className="w-32"
            ariaLabel="Difficulty"
            size="sm"
            value={difficulty}
            onChange={(v) => setDifficulty(v as Difficulty)}
            options={[
              { value: 'easy', label: 'Easy' },
              { value: 'medium', label: 'Medium' },
              { value: 'hard', label: 'Hard' },
            ]}
          />
        </label>
        <button
          type="button"
          onClick={() => void create()}
          disabled={busy || !topic.trim()}
          className="ml-auto rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? 'Writing questions…' : 'Create deck'}
        </button>
      </div>
      {message && <p className={`text-sm ${ok ? 'text-ink-muted dark:text-ink-dark-muted' : 'text-danger'}`}>{message}</p>}
    </div>
  )
}
