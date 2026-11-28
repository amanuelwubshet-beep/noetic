/** SM-2 spaced repetition scheduler. Used by both main and renderer. */
import type { Card } from './types'

const DAY_MS = 86_400_000

/**
 * Apply one review to a card's scheduling state.
 * Mutates and returns the same card.
 *
 * @param grade 0-5 internally; we use 0 (again) and 1 (correct) from the UI
 *              and map onto the SM-2 quality scale.
 */
export function schedule(card: Card, correct: boolean, now = new Date()): Card {
  // SM-2 grades on a 0-5 scale; "correct" maps to 4, "again" to 1.
  const quality = correct ? 4 : 1

  if (quality >= 3) {
    card.reps += 1
    if (card.reps === 1) {
      card.interval = 1
    } else if (card.reps === 2) {
      card.interval = 6
    } else {
      // SM-2 ease adjustment: 0.1 - (5-q)*(0.08+(5-q)*0.02)
      const q = quality
      card.ease = clampEase(card.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
      card.interval = Math.max(1, Math.round(card.interval * card.ease))
    }
  } else {
    card.reps = 0
    card.lapses += 1
    const q = quality
    card.ease = clampEase(card.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
    // Back to the start of the learning ladder.
    card.interval = 1
  }

  card.due = new Date(now.getTime() + card.interval * DAY_MS).toISOString()
  card.lastReviewed = now.toISOString()
  return card
}

function clampEase(ease: number): number {
  return Math.max(1.3, Math.min(2.8, ease))
}

export function isDue(card: Card, now = new Date()): boolean {
  return new Date(card.due).getTime() <= now.getTime()
}

/** Mastery 0..1 combining ease, interval growth and lapse history. */
export function mastery(card: Card): number {
  const intervalScore = Math.min(1, card.interval / 60)
  const easeScore = (card.ease - 1.3) / (2.8 - 1.3)
  const lapsePenalty = Math.min(0.4, card.lapses * 0.08)
  return Math.max(0, Math.min(1, intervalScore * 0.6 + easeScore * 0.4 - lapsePenalty))
}

export function newCardState(): Pick<
  Card,
  'ease' | 'interval' | 'reps' | 'lapses' | 'due' | 'lastReviewed'
> {
  return {
    ease: 2.5,
    interval: 0,
    reps: 0,
    lapses: 0,
    due: new Date().toISOString(),
    lastReviewed: null,
  }
}

/** Human-readable label for a card's next review. */
export function dueLabel(card: Card, now = new Date()): string {
  const diff = new Date(card.due).getTime() - now.getTime()
  const days = Math.round(diff / DAY_MS)
  if (days <= 0) return 'Due now'
  if (days === 1) return 'Tomorrow'
  if (days < 30) return `In ${days} days`
  const months = Math.round(days / 30)
  if (months < 12) return `In ${months} mo`
  return `In ${(days / 365).toFixed(1)} yr`
}
