/**
 * Difficulty levels for practice. Shared by the renderer (picker, filters)
 * so every screen agrees on what "hard" means.
 */
import type { Card } from './types'

export type Level = 'easy' | 'medium' | 'hard'

export const LEVELS: Level[] = ['easy', 'medium', 'hard']

export const LEVEL_INFO: Record<Level, { label: string; blurb: string }> = {
  easy: { label: 'Easy', blurb: 'Recall the idea and use it directly.' },
  medium: { label: 'Medium', blurb: 'Apply the idea to a new example.' },
  hard: { label: 'Hard', blurb: 'Several steps, reasoning or calculation.' },
}

const HARD_CUE = /\b(explain|why|derive|calculate|prove|justify|compare|analy[sz]e)\b/i

/**
 * The level of a card. Uses the tag the generator stored when there is one;
 * otherwise estimates it from the question type and wording, so older decks
 * still split into levels.
 */
export function cardLevel(card: Card): Level {
  if (card.difficulty) return card.difficulty
  switch (card.type) {
    case 'flashcard':
    case 'truefalse':
      return 'easy'
    case 'shortanswer':
      return HARD_CUE.test(card.front) || card.back.length > 160 ? 'hard' : 'medium'
    default:
      return 'medium'
  }
}
