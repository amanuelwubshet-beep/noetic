/**
 * Merge rules shared by the PC app and the phone app. Both sides run the same
 * function, so they converge on the same data.
 *
 * - Decks and cards are matched by id. For a card present on both sides, the
 *   copy reviewed most recently wins.
 * - Units are matched by name; the copy with the longer summary wins.
 * - Review history is the union of both logs.
 * - Progress keeps the entry with the latest review per card.
 * - Notes are matched by id; the most recently edited copy wins.
 * - Deletes and progress resets are recorded as timestamps ("tombstones") and
 *   spread to every copy, so a deleted deck does not come back when an older
 *   copy syncs. A reset wipes review history and card schedules up to its time;
 *   reviews made after the reset are kept.
 * - API keys and settings are never part of a sync.
 */
import type { Card, Deck, Note, ReviewLogEntry, ReviewState, Unit } from './types'

export interface SyncPayload {
  decks: Deck[]
  reviews: ReviewLogEntry[]
  progress: Record<string, ReviewState>
  notes: Note[]
  /** deckId -> ISO time the deck was deleted. Older copies without this field are fine. */
  deleted?: Record<string, string>
  /** deckId -> ISO time the deck's progress was reset. */
  resets?: Record<string, string>
}

const FRESH_CARD = { ease: 2.5, interval: 0, reps: 0, lapses: 0, lastReviewed: null }

function newerCard(a: Card, b: Card): Card {
  const ta = a.lastReviewed ?? ''
  const tb = b.lastReviewed ?? ''
  if (ta !== tb) return tb > ta ? b : a
  return b.reps > a.reps ? b : a
}

/** Put a card back to a new schedule, unless it was reviewed after `at`. */
function resetCard(card: Card, at: string): Card {
  if (card.lastReviewed && card.lastReviewed > at) return card
  return { ...card, ...FRESH_CARD, due: at }
}

function mergeStamps(a: Record<string, string> = {}, b: Record<string, string> = {}): Record<string, string> {
  const out: Record<string, string> = { ...a }
  for (const [id, at] of Object.entries(b)) {
    if (!out[id] || at > out[id]) out[id] = at
  }
  return out
}

function mergeDeck(a: Deck, b: Deck): Deck {
  const cards = new Map<string, Card>()
  for (const c of a.cards) cards.set(c.id, c)
  for (const c of b.cards) {
    const current = cards.get(c.id)
    cards.set(c.id, current ? newerCard(current, c) : c)
  }
  const units = new Map<string, Unit>()
  for (const u of [...a.units, ...b.units]) {
    const current = units.get(u.name)
    if (!current || u.summary.length > current.summary.length) units.set(u.name, u)
  }
  const base = a.cards.length >= b.cards.length ? a : b
  return {
    ...base,
    cards: [...cards.values()],
    units: [...units.values()],
  }
}

export function mergePayloads(local: SyncPayload, remote: SyncPayload): SyncPayload {
  const deleted = mergeStamps(local.deleted, remote.deleted)
  const resets = mergeStamps(local.resets, remote.resets)
  const isDeleted = (deckId: string) => deckId in deleted
  const resetAt = (deckId: string): string | undefined => resets[deckId]

  // Decks
  const decks = new Map<string, Deck>()
  for (const d of local.decks) decks.set(d.id, d)
  for (const d of remote.decks) {
    const current = decks.get(d.id)
    decks.set(d.id, current ? mergeDeck(current, d) : d)
  }
  for (const id of [...decks.keys()]) {
    if (isDeleted(id)) decks.delete(id)
  }
  for (const [id, deck] of decks) {
    const at = resetAt(id)
    if (at) decks.set(id, { ...deck, cards: deck.cards.map((c) => resetCard(c, at)) })
  }

  // Review history: union, keyed by card and timestamp. Drop history of deleted
  // decks and anything from before a reset.
  const reviews = new Map<string, ReviewLogEntry>()
  for (const r of [...local.reviews, ...remote.reviews]) {
    if (isDeleted(r.deckId)) continue
    const at = resetAt(r.deckId)
    if (at && r.at <= at) continue
    reviews.set(`${r.cardId}|${r.at}`, r)
  }

  // Progress: the entry with the latest review per card.
  const progress: Record<string, ReviewState> = { ...local.progress }
  for (const [cardId, incoming] of Object.entries(remote.progress)) {
    const current = progress[cardId]
    if (!current) {
      progress[cardId] = incoming
      continue
    }
    const a = current.lastReviewedAt ?? ''
    const b = incoming.lastReviewedAt ?? ''
    if (b > a || (b === a && incoming.reviews > current.reviews)) progress[cardId] = incoming
  }
  for (const [cardId, state] of Object.entries(progress)) {
    if (isDeleted(state.deckId)) {
      delete progress[cardId]
      continue
    }
    const at = resetAt(state.deckId)
    if (at && (!state.lastReviewedAt || state.lastReviewedAt <= at)) delete progress[cardId]
  }

  // Notes: the most recently edited copy wins.
  const notes = new Map<string, Note>()
  for (const n of local.notes) notes.set(n.id, n)
  for (const n of remote.notes) {
    const current = notes.get(n.id)
    if (!current || n.updatedAt > current.updatedAt) notes.set(n.id, n)
  }

  return {
    decks: [...decks.values()],
    reviews: [...reviews.values()].sort((x, y) => x.at.localeCompare(y.at)),
    progress,
    notes: [...notes.values()],
    deleted,
    resets,
  }
}

/** What the phone remembers about its paired PC. */
export interface SyncConfig {
  host: string
  port: number
  token: string
  pcName: string
  lastSync: string | null
  /** True when the PC's Noetic is too old to merge deletes and resets. */
  pcOutdated?: boolean
}
