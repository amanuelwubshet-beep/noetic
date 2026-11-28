import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { BookOpen, FileText, Layers, Mic, MicOff, NotebookPen, Search } from 'lucide-react'

import { cn } from '../lib/cn'
import { startVoice, voiceSupported, type VoiceSession } from '../lib/voice'
import type { Card, Deck, Note, Unit } from '@shared/types'

type Route = 'library' | 'units' | 'study' | 'notes'

/** Where a result sends the user: the exact deck, unit or note. */
export interface SearchTarget {
  route: Route
  deckId?: string
  unit?: string
  noteId?: string
}

interface Hit extends SearchTarget {
  id: string
  kind: 'unit' | 'question' | 'note'
  title: string
  snippet: string
  where: string
  score: number
}

/** Show at most this many results per kind; the count still reports every match. */
const CAP: Record<Hit['kind'], number> = { unit: 60, note: 60, question: 150 }

/** Escape text for use inside a regular expression. */
function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * One regular expression per query word. It matches the word at the start of
 * any word in the text, so "newton" finds "Newton's" and "newtons", and a
 * plural query "newtons" also finds "newton".
 */
function termPattern(term: string): RegExp {
  const forms = [term]
  if (term.length > 3 && term.endsWith('s')) forms.push(term.slice(0, -1))
  return new RegExp(`\\b(?:${forms.map(escapeRe).join('|')})\\w*`, 'gi')
}

/** A short excerpt around the first match, so results show context. */
function excerpt(text: string, patterns: RegExp[]): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  let at = -1
  let len = 0
  for (const p of patterns) {
    p.lastIndex = 0
    const m = p.exec(flat)
    if (m && (at < 0 || m.index < at)) {
      at = m.index
      len = m[0].length
    }
  }
  if (at < 0) return flat.slice(0, 160)
  const start = Math.max(0, at - 70)
  const end = Math.min(flat.length, at + len + 110)
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`
}

/** Wrap every match of the query words in a highlight mark. */
function highlight(text: string, patterns: RegExp[]): ReactNode {
  const ranges: Array<[number, number]> = []
  for (const p of patterns) {
    p.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = p.exec(text)) !== null) {
      ranges.push([m.index, m.index + m[0].length])
      if (m[0].length === 0) p.lastIndex++
    }
  }
  if (ranges.length === 0) return text
  ranges.sort((a, b) => a[0] - b[0])
  const merged: Array<[number, number]> = []
  for (const r of ranges) {
    const last = merged[merged.length - 1]
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1])
    else merged.push([r[0], r[1]])
  }
  const out: ReactNode[] = []
  let pos = 0
  merged.forEach(([s, e], i) => {
    if (s > pos) out.push(text.slice(pos, s))
    out.push(
      <mark key={i} className="rounded bg-brand-100 px-0.5 text-ink dark:bg-brand-500/30 dark:text-ink-dark">
        {text.slice(s, e)}
      </mark>,
    )
    pos = e
  })
  if (pos < text.length) out.push(text.slice(pos))
  return out
}

/** Run the search. Every query word must match; results are ranked by relevance. */
function search(query: string, decks: Deck[], notes: Note[]): { hits: Hit[]; totals: Record<Hit['kind'], number> } {
  const terms = query.trim().split(/\s+/).filter(Boolean)
  const totals = { unit: 0, question: 0, note: 0 }
  if (terms.length === 0) return { hits: [], totals }

  const patterns = terms.map(termPattern)
  const phrase = query.trim().toLowerCase()
  const allMatch = (text: string) =>
    patterns.every((p) => {
      p.lastIndex = 0
      return p.test(text)
    })
  const titleMatches = (text: string) => patterns.filter((p) => {
    p.lastIndex = 0
    return p.test(text)
  }).length

  const hits: Hit[] = []
  const push = (kind: Hit['kind'], hit: Omit<Hit, 'kind' | 'score'>, score: number) => {
    totals[kind] += 1
    hits.push({ ...hit, kind, score })
  }

  for (const deck of decks) {
    for (const unit of deck.units) {
      const body = [unit.name, unit.summary, ...unit.keyPoints].join(' ')
      if (!allMatch(body)) continue
      const score = titleMatches(unit.name) * 3 + (body.toLowerCase().includes(phrase) ? 4 : 0) + 2
      push(
        'unit',
        {
          id: `u-${deck.id}-${unit.name}`,
          title: unit.name,
          snippet: excerpt(body, patterns),
          where: `${deck.title} · pp. ${unit.pageStart}–${unit.pageEnd}`,
          route: 'units',
          deckId: deck.id,
          unit: unit.name,
        },
        score,
      )
    }
    for (const card of deck.cards) {
      const body = [card.front, card.back, ...(card.options ?? []), card.explanation ?? ''].join(' ')
      if (!allMatch(body)) continue
      const unit = unitOf(card, deck.units)
      const score = titleMatches(card.front) * 3 + (body.toLowerCase().includes(phrase) ? 4 : 0) + 1
      push(
        'question',
        {
          id: `q-${card.id}`,
          title: card.front,
          snippet: card.back ? excerpt(card.back, patterns) : '',
          where: `${deck.title}${card.sourcePage !== undefined ? ` · p. ${card.sourcePage}` : ''}`,
          route: 'units',
          deckId: deck.id,
          unit: unit?.name,
        },
        score,
      )
    }
  }
  for (const note of notes) {
    const body = `${note.title} ${note.body}`
    if (!allMatch(body)) continue
    const score = titleMatches(note.title) * 3 + (body.toLowerCase().includes(phrase) ? 4 : 0) + 2
    push(
      'note',
      {
        id: `n-${note.id}`,
        title: note.title,
        snippet: excerpt(note.body, patterns),
        where: 'Your note',
        route: 'notes',
        noteId: note.id,
      },
      score,
    )
  }

  // Best matches first; within equal scores, units, then notes, then questions.
  const order: Record<Hit['kind'], number> = { unit: 0, note: 1, question: 2 }
  hits.sort((a, b) => b.score - a.score || order[a.kind] - order[b.kind])

  // Keep a fair share of each kind so common words cannot hide notes.
  const shown: Hit[] = []
  const used = { unit: 0, note: 0, question: 0 }
  for (const hit of hits) {
    if (used[hit.kind] >= CAP[hit.kind]) continue
    used[hit.kind] += 1
    shown.push(hit)
  }
  return { hits: shown, totals }
}

/** The unit a question belongs to, found through its unit number. */
function unitOf(card: Card, units: Unit[]): Unit | undefined {
  if (card.unit === undefined) return undefined
  return units.find((u) => u.number === card.unit)
}

const KIND_LABEL: Record<Hit['kind'], string> = {
  unit: 'Unit',
  question: 'Question',
  note: 'Note',
}

const KIND_ICON: Record<Hit['kind'], ReactNode> = {
  unit: <Layers className="h-3.5 w-3.5" />,
  question: <FileText className="h-3.5 w-3.5" />,
  note: <NotebookPen className="h-3.5 w-3.5" />,
}

export function SearchPage({
  decks,
  onOpen,
}: {
  decks: Deck[]
  onOpen: (target: SearchTarget) => void
}) {
  const [query, setQuery] = useState('')
  const [notes, setNotes] = useState<Note[]>([])
  const [listening, setListening] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const voice = useRef<VoiceSession | null>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => () => void voice.current?.stop(), [])

  async function toggleVoice() {
    // Stop whenever a session is running, even if the on-screen state has drifted.
    const running = voice.current
    if (running) {
      voice.current = null
      setListening(false)
      await running.stop()
      return
    }
    setVoiceError('')
    setQuery('')
    const session = startVoice({
      onText: (text) => setQuery(text),
      onEnd: (text) => {
        if (text) setQuery(text)
        voice.current = null
        setListening(false)
        input.current?.focus()
      },
      onError: (message) => {
        setVoiceError(message)
        voice.current = null
        setListening(false)
      },
    })
    if (session) {
      voice.current = session
      setListening(true)
    }
  }

  useEffect(() => {
    input.current?.focus()
    let cancelled = false
    void window.amex
      .getNotes()
      .then((list) => {
        if (!cancelled) setNotes(list)
      })
      .catch(() => {
        if (!cancelled) setNotes([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  const { hits, totals } = useMemo(() => search(query, decks, notes), [query, decks, notes])
  const patterns = useMemo(
    () => query.trim().split(/\s+/).filter(Boolean).map(termPattern),
    [query],
  )
  const total = totals.unit + totals.question + totals.note
  const hasQuery = query.trim().length > 0

  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-ink-dark">Search</h1>
        <p className="mt-1 text-sm text-ink-muted dark:text-ink-dark-muted">
          Find a topic across every textbook, unit summary, question and note. Press Ctrl+K from anywhere.
        </p>
      </header>

      <label className="card-surface flex items-center gap-3 px-4 py-3">
        <Search className="h-4 w-4 shrink-0 text-ink-faint" />
        <input
          ref={input}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Try “Ohm's law”, “photosynthesis” or “Newton”"
          className="w-full bg-transparent text-[15px] outline-none placeholder:text-ink-faint"
          aria-label="Search topics"
        />
        {voiceSupported() && (
          <button
            type="button"
            onClick={() => void toggleVoice()}
            aria-label={listening ? 'Stop voice search' : 'Search by voice'}
            className={cn(
              'grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors',
              listening
                ? 'animate-pulse bg-brand-500 text-white'
                : 'text-ink-muted hover:bg-brand-100 dark:text-ink-dark-muted dark:hover:bg-brand-500/20',
            )}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
        )}
        {hasQuery && (
          <span className="shrink-0 text-[12px] tabular-nums text-ink-faint">
            {total} result{total === 1 ? '' : 's'}
          </span>
        )}
      </label>

      {listening && (
        <p className="mt-2 text-[12px] text-brand-500">Listening… speak your search, then click the mic to stop.</p>
      )}
      {voiceError && <p className="mt-2 text-[12px] text-red-500">{voiceError}</p>}

      {hasQuery && (
        <p className="mt-2 text-[12px] text-ink-faint">
          {totals.unit} unit{totals.unit === 1 ? '' : 's'} · {totals.note} note{totals.note === 1 ? '' : 's'} ·{' '}
          {totals.question} question{totals.question === 1 ? '' : 's'}
          {(totals.unit > CAP.unit || totals.note > CAP.note || totals.question > CAP.question) &&
            ' · showing the most relevant'}
        </p>
      )}

      {!hasQuery && (
        <p className="mt-6 text-sm text-ink-faint">
          Every word you type must match. “newton” also finds “Newton's” and “newtons”. Click a result to open it.
        </p>
      )}

      {hasQuery && hits.length === 0 && (
        <p className="mt-6 text-sm text-ink-faint">Nothing matches “{query.trim()}”. Try fewer or different words.</p>
      )}

      {hits.length > 0 && (
        <ul className="mt-5 space-y-2">
          {hits.map((hit) => (
            <li key={hit.id}>
              <button
                type="button"
                onClick={() =>
                  onOpen({ route: hit.route, deckId: hit.deckId, unit: hit.unit, noteId: hit.noteId })
                }
                className={cn(
                  'card-surface w-full p-4 text-left transition-colors',
                  'hover:border-brand-400 dark:hover:border-brand-400',
                )}
              >
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-ink-faint dark:text-ink-dark-faint">
                  {KIND_ICON[hit.kind]}
                  {KIND_LABEL[hit.kind]}
                  <span className="font-normal normal-case tracking-normal">· {hit.where}</span>
                </div>
                <div className="mt-1.5 text-sm font-medium text-ink dark:text-ink-dark">
                  {highlight(hit.title, patterns)}
                </div>
                {hit.snippet && (
                  <div className="mt-1 text-[13px] leading-relaxed text-ink-muted dark:text-ink-dark-muted">
                    {highlight(hit.snippet, patterns)}
                  </div>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      {!hasQuery && decks.length > 0 && (
        <div className="mt-8 flex items-center gap-2 text-[12px] text-ink-faint">
          <BookOpen className="h-3.5 w-3.5" />
          Searching {decks.length} textbook{decks.length === 1 ? '' : 's'} and {notes.length} note
          {notes.length === 1 ? '' : 's'}
        </div>
      )}
    </div>
  )
}
