import { useEffect, useMemo, useRef, useState } from 'react'
import { NotebookPen, Plus, Search, Square, Trash2, Volume2 } from 'lucide-react'

import { Button } from '../components/Button'
import { EmptyState } from '../components/Banner'
import { CurriculumPicker, curriculumNoteBody, subtopicsOf } from '../components/CurriculumPicker'
import { cn } from '../lib/cn'
import type { Deck, Note } from '@shared/types'

type SaveState = 'saved' | 'unsaved' | 'saving' | 'error'

const AUTOSAVE_MS = 600

function formatDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

type SpeechState = 'idle' | 'playing'

/** Plain text for the speech tool: drop divider lines and collapse whitespace. */
function speechText(title: string, body: string): string {
  return [title, body]
    .map((p) => p.replace(/[─━]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 0)
    .join('. ')
}

/** Image lines in a note body: ![caption](figures/name.png). */
function noteFigures(body: string): { caption: string; src: string }[] {
  const out: { caption: string; src: string }[] = []
  for (const m of body.matchAll(/!\[([^\]]*)\]\(([^)\s]+)\)/g)) {
    out.push({ caption: m[1], src: m[2] })
  }
  return out
}

/** First non-empty line of a note body, for the list preview. */
function preview(body: string): string {
  const line = body.split('\n').find((l) => l.trim().length > 0)
  return line?.trim() ?? 'No text yet'
}

export function NotesPage({ initialNoteId }: { initialNoteId?: string } = {}) {
  const [notes, setNotes] = useState<Note[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [decks, setDecks] = useState<Deck[]>([])
  const [pickGrade, setPickGrade] = useState<number | null>(null)
  const [pickDeckId, setPickDeckId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [speech, setSpeech] = useState<SpeechState>('idle')
  const [speechNote, setSpeechNote] = useState('')
  // Each Listen gets a number; only the latest one may update the button.
  const speechRun = useRef(0)

  // Stop reading when switching notes or leaving the page.
  useEffect(() => {
    speechRun.current += 1
    setSpeech('idle')
    setSpeechNote('')
    void window.amex.stopSpeech()
  }, [selectedId])

  useEffect(
    () => () => {
      speechRun.current += 1
      void window.amex.stopSpeech()
    },
    [],
  )

  /** Read the note as it is on screen now, including edits not yet saved. */
  async function listen() {
    const text = speechText(title, body)
    if (!text) return
    const run = ++speechRun.current
    setSpeech('playing')
    setSpeechNote('')
    try {
      const { voicePack } = await window.amex.getSettings()
      const result = await window.amex.speak(text, voicePack)
      if (run === speechRun.current && !result.ok) setSpeechNote(result.message)
    } catch {
      if (run === speechRun.current) setSpeechNote('Could not start speech.')
    }
    if (run === speechRun.current) setSpeech('idle')
  }

  function stopListening() {
    speechRun.current += 1
    setSpeech('idle')
    void window.amex.stopSpeech()
  }

  // The autosave timer reads the latest draft through refs, so it never saves stale text.
  const draft = useRef({ id: '', title: '', body: '' })
  const timer = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const [list, deckList] = await Promise.all([window.amex.getNotes(), window.amex.getDecks()])
        if (cancelled) return
        setDecks(deckList)
        setNotes(list)
        const wanted = list.find((n) => n.id === initialNoteId)
        setSelectedId(wanted?.id ?? list[0]?.id ?? null)
      } catch {
        if (!cancelled) setSaveState('error')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const selected = useMemo(() => notes.find((n) => n.id === selectedId) ?? null, [notes, selectedId])

  const pickedDeck = useMemo(
    () => decks.find((d) => d.id === pickDeckId && d.grade === pickGrade) ?? null,
    [decks, pickDeckId, pickGrade],
  )
  const pickedSubtopics = useMemo(() => {
    const q = query.trim().toLowerCase()
    return subtopicsOf(pickedDeck).filter((u) => !q || u.name.toLowerCase().includes(q))
  }, [pickedDeck, query])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return notes
    return notes.filter(
      (n) => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q),
    )
  }, [notes, query])

  /** Write the current draft to disk, then reflect the saved note in the list. */
  async function persist() {
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
    const { id, title: t, body: b } = draft.current
    if (!id) return
    setSaveState('saving')
    try {
      const saved = await window.amex.saveNote({ id, title: t, body: b })
      setNotes((prev) => {
        const exists = prev.some((n) => n.id === saved.id)
        return exists ? prev.map((n) => (n.id === saved.id ? saved : n)) : [saved, ...prev]
      })
      // Only mark saved if nothing was typed while the save was in flight.
      const same = draft.current.title === t && draft.current.body === b
      setSaveState(same ? 'saved' : 'unsaved')
    } catch {
      setSaveState('error')
    }
  }

  function schedule(nextTitle: string, nextBody: string) {
    draft.current = { ...draft.current, title: nextTitle, body: nextBody }
    setSaveState('unsaved')
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void persist(), AUTOSAVE_MS)
  }

  /** Save any pending edit before switching to another note. */
  async function select(id: string) {
    if (timer.current !== null) await persist()
    const next = notes.find((n) => n.id === id)
    if (!next) return
    setSelectedId(id)
    setTitle(next.title)
    setBody(next.body)
    draft.current = { id: next.id, title: next.title, body: next.body }
    setSaveState('saved')
  }

  // Keep the editor in step with whichever note is selected.
  useEffect(() => {
    if (!selected) return
    if (draft.current.id === selected.id && timer.current !== null) return
    setTitle(selected.title)
    setBody(selected.body)
    draft.current = { id: selected.id, title: selected.title, body: selected.body }
  }, [selected])

  /** Open the note for a curriculum sub-topic, creating it the first time. */
  async function pickCurriculum(noteTitle: string, noteBody: string) {
    if (timer.current !== null) await persist()
    const existing = notes.find((n) => n.title === noteTitle)
    if (existing) {
      await select(existing.id)
      return
    }
    setSaveState('saving')
    try {
      const created = await window.amex.saveNote({ id: '', title: noteTitle, body: noteBody })
      setNotes((prev) => [created, ...prev])
      setSelectedId(created.id)
      setTitle(created.title)
      setBody(created.body)
      draft.current = { id: created.id, title: created.title, body: created.body }
      setSaveState('saved')
    } catch {
      setSaveState('error')
    }
  }

  async function createNote() {
    if (timer.current !== null) await persist()
    setSaveState('saving')
    try {
      const created = await window.amex.saveNote({ id: '', title: 'Untitled note', body: '' })
      setNotes((prev) => [created, ...prev])
      setSelectedId(created.id)
      setTitle(created.title)
      setBody('')
      draft.current = { id: created.id, title: created.title, body: '' }
      setSaveState('saved')
    } catch {
      setSaveState('error')
    }
  }

  async function removeNote() {
    if (!selected) return
    if (!window.confirm(`Delete “${selected.title}”? This cannot be undone.`)) return
    if (timer.current !== null) {
      window.clearTimeout(timer.current)
      timer.current = null
    }
    try {
      await window.amex.deleteNote(selected.id)
    } catch {
      setSaveState('error')
      return
    }
    const remaining = notes.filter((n) => n.id !== selected.id)
    setNotes(remaining)
    const next = remaining[0] ?? null
    setSelectedId(next?.id ?? null)
    setTitle(next?.title ?? '')
    setBody(next?.body ?? '')
    draft.current = next
      ? { id: next.id, title: next.title, body: next.body }
      : { id: '', title: '', body: '' }
    setSaveState('saved')
  }

  if (notes.length === 0) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-8 py-8">
        <CurriculumPicker
          decks={decks}
          grade={pickGrade}
          deckId={pickDeckId}
          onGrade={setPickGrade}
          onDeck={setPickDeckId}
          onPick={(t, b) => void pickCurriculum(t, b)}
        />
        <EmptyState
          icon={<NotebookPen className="h-7 w-7" />}
          title="No notes yet"
          description="Write down anything you want to remember about your textbooks, units or study plan."
          action={
            <Button onClick={() => void createNote()} icon={<Plus className="h-4 w-4" />}>
              New note
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-8 py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">Notes</h1>
          <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
            {notes.length} note{notes.length === 1 ? '' : 's'} · saved automatically on this computer
          </p>
        </div>
        <Button onClick={() => void createNote()} icon={<Plus className="h-4 w-4" />}>
          New note
        </Button>
      </header>

      <div className="mb-4">
        <CurriculumPicker
          decks={decks}
          grade={pickGrade}
          deckId={pickDeckId}
          onGrade={setPickGrade}
          onDeck={setPickDeckId}
          onPick={(t, b) => void pickCurriculum(t, b)}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-[280px_minmax(0,1fr)]">
        {/* List */}
        <section className="card-surface flex min-h-[420px] flex-col p-4">
          <label className="mb-2 flex items-center gap-2 rounded-2xl bg-surface px-3 py-2 shadow-clay-press dark:bg-surface-dark">
            <Search className="h-4 w-4 shrink-0 text-ink-faint" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search notes"
              className="w-full bg-transparent text-sm outline-none placeholder:text-ink-faint"
            />
          </label>

          <ul className="max-h-[560px] flex-1 space-y-1 overflow-y-auto pr-0.5">
            {pickedDeck ? (
              <>
                <li className="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted dark:text-ink-dark-muted">
                  Grade {pickGrade} · {pickedDeck.subject ?? pickedDeck.title}
                </li>
                {pickedSubtopics.length === 0 && (
                  <li className="px-2 py-6 text-center text-sm text-ink-faint">No sub-topics match.</li>
                )}
                {pickedSubtopics.map((u) => {
                  const active = selected?.title === u.name
                  return (
                    <li key={u.subtopicKey}>
                      <button
                        onClick={() => void pickCurriculum(u.name, curriculumNoteBody(u))}
                        aria-current={active ? 'true' : undefined}
                        className={cn(
                          'w-full rounded-2xl px-3.5 py-3 text-left transition-all duration-200 hover:-translate-y-px',
                          active ? 'bg-brand-50 shadow-clay dark:bg-brand-500/15' : 'hover:bg-surface dark:hover:bg-surface',
                        )}
                      >
                        <div className="truncate text-sm font-semibold text-ink dark:text-ink-dark">{u.name}</div>
                        <div className="mt-1 truncate text-[12px] text-ink-muted dark:text-ink-dark-muted">
                          {u.keyPoints[0] ?? 'Notes not written yet'}
                        </div>
                      </button>
                    </li>
                  )
                })}
              </>
            ) : (
              <>
            {visible.length === 0 && (
              <li className="px-2 py-6 text-center text-sm text-ink-faint">No notes match “{query}”.</li>
            )}
            {visible.map((n) => {
              const active = n.id === selectedId
              return (
                <li key={n.id}>
                  <button
                    onClick={() => void select(n.id)}
                    aria-current={active ? 'true' : undefined}
                    className={cn(
                      'w-full rounded-2xl px-3.5 py-3 text-left transition-all duration-200 hover:-translate-y-px',
                      active
                        ? 'bg-brand-50 shadow-clay dark:bg-brand-500/15'
                        : 'hover:bg-surface dark:hover:bg-surface',
                    )}
                  >
                    <div className="truncate text-sm font-semibold text-ink dark:text-ink-dark">{n.title}</div>
                    <div className="mt-1 truncate text-[12px] text-ink-muted dark:text-ink-dark-muted">
                      {preview(n.body)}
                    </div>
                    <div className="mt-1 text-[11px] text-ink-faint dark:text-ink-dark-faint">
                      {formatDate(n.updatedAt)}
                    </div>
                  </button>
                </li>
              )
            })}
              </>
            )}
          </ul>
        </section>

        {/* Editor */}
        <section className="card-surface flex min-h-[420px] flex-col p-5">
          {selected ? (
            <>
              <div className="mb-4 flex items-center justify-between gap-2">
                <span
                  className={cn(
                    'text-[11px] font-semibold uppercase tracking-wide',
                    saveState === 'error'
                      ? 'text-danger'
                      : saveState === 'saved'
                        ? 'text-success-dark dark:text-success'
                        : 'text-ink-faint dark:text-ink-dark-faint',
                  )}
                >
                  {saveState === 'saved' && 'Saved'}
                  {saveState === 'unsaved' && 'Editing…'}
                  {saveState === 'saving' && 'Saving…'}
                  {saveState === 'error' && 'Could not save'}
                </span>
                <div className="flex items-center gap-2">
                  {speechNote && (
                    <span className="max-w-[260px] text-[11px] text-danger">{speechNote}</span>
                  )}
                  {speech === 'idle' ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void listen()}
                      icon={<Volume2 className="h-3.5 w-3.5" />}
                    >
                      Listen
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={stopListening}
                      icon={<Square className="h-3.5 w-3.5" />}
                    >
                      Stop
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void removeNote()}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Delete
                  </Button>
                </div>
              </div>

              <input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value)
                  schedule(e.target.value, body)
                }}
                placeholder="Note title"
                className="mb-2 w-full bg-transparent text-2xl font-semibold tracking-tight text-ink outline-none placeholder:text-ink-faint dark:text-ink-dark"
              />

              <textarea
                value={body}
                onChange={(e) => {
                  setBody(e.target.value)
                  schedule(title, e.target.value)
                }}
                placeholder="Write your note here…"
                className="min-h-[420px] w-full flex-1 resize-y rounded-2xl bg-surface p-4 text-[15px] leading-relaxed text-ink shadow-clay-press outline-none placeholder:text-ink-faint dark:bg-surface-dark dark:text-ink-dark"
              />

              {noteFigures(body).length > 0 && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {noteFigures(body).map((f) => (
                    <figure
                      key={f.src}
                      className="overflow-hidden rounded-2xl bg-white p-4 shadow-clay-press dark:bg-surface-dark"
                    >
                      <img src={f.src} alt={f.caption} className="w-full rounded-lg" />
                      {f.caption && (
                        <figcaption className="mt-2 text-center text-[12px] text-ink-faint dark:text-ink-dark-faint">
                          {f.caption}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              )}

              <p className="mt-2 text-[11px] text-ink-faint dark:text-ink-dark-faint">
                Last edited {formatDate(selected.updatedAt)}
              </p>
            </>
          ) : (
            <p className="m-auto text-sm text-ink-faint">Select a note to read or edit it.</p>
          )}
        </section>
      </div>
    </div>
  )
}
