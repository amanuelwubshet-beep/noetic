/**
 * Practice decks written from a topic the student types, instead of a PDF.
 * The AI writes questions at the chosen difficulty and the result is saved as
 * an ordinary deck, so it studies, syncs and exports like any other deck.
 */
import { randomUUID } from 'node:crypto'
import { chatWithFailover, LlmError, type ChatMessage } from './llm'
import { parseCards, lastParseError, extractJson } from './generator'
import type { Deck, ProviderConfig } from '../shared/types'

export type Difficulty = 'easy' | 'medium' | 'hard'

export interface TopicDeckOptions {
  topic: string
  count: number
  difficulty: Difficulty
}

const DIFFICULTY_GUIDE: Record<Difficulty, string> = {
  easy: 'introductory: recall of key terms and basic ideas.',
  medium: 'standard exam level: the student must apply the idea to a new example.',
  hard: 'difficult, the kind found in final exams: multi-step reasoning, close distractors in multiple choice, and questions that test common misconceptions.',
}

const SYSTEM_PROMPT = `You are an expert exam writer for secondary and university students.
You write practice questions about the topic the student asks for.

Rules you must always follow:
1. Reply with a single JSON object and nothing else. No prose, no markdown fences.
2. Top-level shape: {"cards": [ ...card objects... ]}
3. Each card object has:
   - "type": one of "flashcard", "mcq", "truefalse", "shortanswer", "fillblank"
   - "front": the question, term, or prompt
   - "back": the answer text (for mcq, the correct option's text)
   - "options": ONLY for mcq, an array of exactly 4 answer strings
   - "correctIndex": ONLY for mcq, integer 0-3, the index of the correct option
   - "explanation": one sentence on why the answer is correct
4. Questions must be accurate and correct for the topic. Do not write questions with uncertain answers.
5. For "truefalse", write "back" as exactly "True" or "False".
6. For "fillblank", write the question with ___ marking the gap, and "back" as the full correct sentence.
7. Write math in plain text (for example x^2 + 3x - 5). Never use LaTeX, dollar signs or markdown bold.
8. Escape quotes and newlines inside JSON strings properly.`

function buildUserPrompt(opts: TopicDeckOptions): string {
  return `Topic: ${opts.topic}

Difficulty: ${opts.difficulty} — ${DIFFICULTY_GUIDE[opts.difficulty]}

Write exactly ${opts.count} practice cards about this topic. Mix the card types. JSON only.`
}

/** Generate a deck for a topic. Throws LlmError when the model cannot produce valid cards. */
export async function generateTopicDeck(
  cfgs: ProviderConfig[],
  opts: TopicDeckOptions,
  signal?: AbortSignal,
): Promise<Deck> {
  const deckId = randomUUID()
  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: buildUserPrompt(opts) },
  ]

  let lastError: string | null = null
  for (let attempt = 0; attempt < 3; attempt++) {
    const { text: raw } = await chatWithFailover(cfgs, messages, signal)
    const cards = parseCards(raw, deckId, 0).map((c) => {
      const { sourcePage: _page, ...rest } = c
      return rest
    })
    if (cards.length > 0) {
      const used = cfgs[0]
      return {
        id: deckId,
        title: `${opts.topic.slice(0, 80)} (${opts.difficulty})`,
        sourceFile: 'Written topic',
        createdAt: new Date().toISOString(),
        units: [],
        cards,
        generator: `AI practice: ${used.presetId ?? used.kind} ${used.model}`,
      }
    }
    lastError = lastParseError(raw)
    messages.push({ role: 'assistant', content: raw.slice(0, 800) })
    messages.push({
      role: 'user',
      content: `That response could not be used: ${lastError}. Return ONLY a valid JSON object matching the required schema. No markdown, no explanation.`,
    })
  }
  throw new LlmError('The model did not return usable questions after 3 attempts', lastError ?? undefined)
}


export interface AnswerCheck {
  correct: boolean
  /** Short feedback: why the typed answer is right or wrong. */
  feedback: string
}

/**
 * Grade the student's typed answer against the card's correct answer, using
 * the same AI provider. When the answer is wrong, the card's explanation is
 * returned as well so the student can see why.
 */
export async function checkAnswer(
  cfgs: ProviderConfig[],
  card: { front: string; back: string; options?: string[]; explanation?: string },
  studentAnswer: string,
): Promise<AnswerCheck & { explanation: string | null }> {
  const options = card.options?.length ? `\nOptions: ${card.options.join(' | ')}` : ''
  const messages: ChatMessage[] = [
    {
      role: 'system',
      content:
        'You grade a student\'s typed answer to a practice question. Be fair: accept any answer that means the same thing as the correct answer, even with different wording. Reply with a single JSON object and nothing else: {"correct": true or false, "feedback": "one short sentence"}.',
    },
    {
      role: 'user',
      content: `Question: ${card.front}${options}\nCorrect answer: ${card.back}\nStudent's answer: ${studentAnswer}`,
    },
  ]
  const { text: raw } = await chatWithFailover(cfgs, messages)
  const json = extractJson(raw)
  let parsed: { correct?: unknown; feedback?: unknown } = {}
  try {
    parsed = JSON.parse(json ?? '{}')
  } catch {
    throw new LlmError('The AI did not return a usable grade. Try again.')
  }
  const correct = parsed.correct === true
  return {
    correct,
    feedback: typeof parsed.feedback === 'string' ? parsed.feedback : '',
    explanation: correct ? null : card.explanation ?? null,
  }
}
