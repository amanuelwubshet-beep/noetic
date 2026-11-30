import { TopicDeckForm } from '../components/TopicDeckForm'
import { PracticeRunner } from '../components/PracticeRunner'

/** Flashcards: write the kind of question to practise; the AI writes it as a deck. */
export function PracticePage({ onChanged }: { onChanged: () => Promise<void> | void }) {
  return (
    <div className="mx-auto max-w-3xl space-y-4 px-6 py-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">Flashcards</h1>
        <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
          Write the kind of question you want to practise. The AI you set up in Settings (the same one Questions
          uses) writes questions at the difficulty you choose and saves them as a deck to study.
        </p>
      </header>
      <TopicDeckForm onCreated={onChanged} />
      <PracticeRunner />
    </div>
  )
}
