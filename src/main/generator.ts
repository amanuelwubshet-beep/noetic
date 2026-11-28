/**
 * Card generation: build a prompt, call the model, extract JSON, validate.
 *
 * Small local models are unreliable JSON emitters, so every parse failure
 * triggers one repair attempt with the malformed text fed back as context.
 */
import { randomUUID } from 'node:crypto'
import type { Card, CardType, TextChunk } from '../shared/types'
import { newCardState } from '../shared/sm2'
import { chatWithFailover, LlmError, type ChatMessage } from './llm'
import type { ProviderConfig } from '../shared/types'

const VALID_TYPES: CardType[] = [
  'flashcard',
  'mcq',
  'truefalse',
  'shortanswer',
  'fillblank',
]

const SYSTEM_PROMPT = `You are an expert exam writer for secondary and university students.
You turn textbook passages into study material.

Rules you must always follow:
1. Reply with a single JSON object and nothing else. No prose, no markdown fences.
2. Top-level shape: {"cards": [ ...card objects... ]}
3. Each card object has:
   - "type": one of "flashcard", "mcq", "truefalse", "shortanswer", "fillblank"
   - "front": the question, term, or prompt
   - "back": the answer text (for mcq, the correct option's text)
   - "options": ONLY for mcq — an array of exactly 4 answer strings
   - "correctIndex": ONLY for mcq — integer 0-3, the index of the correct option
   - "explanation": optional one-sentence reason the answer is correct
4. Every question must be answerable using ONLY the passage provided.
5. Never invent facts that are not in the passage.
6. Avoid trivial questions. Test understanding, not just word recall.
7. For "truefalse", write "back" as exactly "True" or "False".
8. For "fillblank", write the question with ___ marking the gap, and "back" as the full correct sentence.
9. Escape quotes and newlines inside JSON strings properly.
10. If the passage is empty or unreadable, return {"cards": []}.`

function buildUserPrompt(chunk: TextChunk, count: number): string {
  const chapter = chunk.chapter ? `Chapter/section: ${chunk.chapter}\n` : ''
  return `${chapter}Textbook passage (page ${chunk.page}):

"""
${chunk.text}
"""

Write exactly ${count} study cards from this passage. Distribute them sensibly across the card types available. JSON only.`
}

export interface GenerateResult {
  cards: Card[]
  attempts: number
}

/** Generate cards for one chunk. Throws LlmError if nothing valid was produced. */
export async function generateForChunk(
  cfgs: ProviderConfig[],
  chunk: TextChunk,
  deckId: string,
  count: number,
  signal?: AbortSignal,
): Promise<GenerateResult> {
  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: buildUserPrompt(chunk, count) },
  ]

  let lastError: string | null = null

  for (let attempt = 0; attempt < 3; attempt++) {
    const { text: raw } = await chatWithFailover(cfgs, messages, signal)
    const parsed = parseCards(raw, deckId, chunk.page)

    if (parsed.length > 0) {
      return { cards: parsed, attempts: attempt + 1 }
    }
    lastError = lastParseError(raw)

    // Feed the failure back so the model can correct itself.
    messages.push({ role: 'assistant', content: raw.slice(0, 800) })
    messages.push({
      role: 'user',
      content: `That response could not be used: ${lastError}. Return ONLY a valid JSON object matching the required schema. No markdown, no explanation.`,
    })
  }

  throw new LlmError(
    `Model failed to produce valid cards after 3 attempts`,
    lastError ?? undefined,
  )
}

let lastParseErrorDetail: string | null = null
export function lastParseError(raw: string): string {
  return lastParseErrorDetail ?? `unparseable response (${raw.slice(0, 60)}…)`
}

const SUMMARY_SYSTEM_PROMPT = `You are an expert tutor who writes clear study notes for students.
You are given one unit of a textbook and must condense it.

Reply with a single JSON object and nothing else. No prose, no markdown fences.

Required shape:
{
  "summary": "three to five sentences describing what this unit covers and what the student should take away",
  "keyPoints": ["four to eight short bullet points, each a single complete idea"]
}

Rules:
1. Base everything strictly on the supplied text. Never introduce outside facts.
2. Write for a student meeting this topic for the first time.
3. Define technical terms the first time they appear.
4. keyPoints must each be one idea, under 120 characters, no trailing period needed.
5. Do not write questions; this is a summary.`

export interface UnitSummary {
  summary: string
  keyPoints: string[]
}

/**
 * Summarize one unit.
 *
 * Text is capped because a whole unit can exceed the model's context; the
 * middle of a chapter is usually the least exam-relevant part.
 */
export async function summarizeUnit(
  cfgs: ProviderConfig[],
  unitName: string,
  text: string,
  signal?: AbortSignal,
): Promise<UnitSummary> {
  const trimmed = text.length > 24_000 ? `${text.slice(0, 24_000)}\n[…]` : text

  const messages: ChatMessage[] = [
    { role: 'system', content: SUMMARY_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Unit: ${unitName}\n\nTextbook text:\n"""\n${trimmed}\n"""\n\nReturn the JSON object now.`,
    },
  ]

  const { text: raw } = await chatWithFailover(cfgs, messages, signal)
  const result = parseSummary(raw)

  if (result) return result

  // One repair attempt, as with card generation.
  messages.push({ role: 'assistant', content: raw.slice(0, 600) })
  messages.push({
    role: 'user',
    content: `That was not valid: ${lastParseErrorDetail}. Return ONLY {"summary": "...", "keyPoints": ["..."]}.`,
  })

  const retry = parseSummary(
    (await chatWithFailover(cfgs, messages, signal)).text,
  )
  if (retry) return retry

  throw new LlmError('Model could not produce a summary', lastParseErrorDetail ?? undefined)
}

function parseSummary(raw: string): UnitSummary | null {
  lastParseErrorDetail = null
  const json = extractJson(raw)
  if (!json) {
    lastParseErrorDetail = 'no JSON object in response'
    return null
  }

  let data: any
  try {
    data = JSON.parse(json)
  } catch (err) {
    lastParseErrorDetail = `JSON syntax error: ${(err as Error).message.slice(0, 100)}`
    return null
  }

  const summary = cleanText(data?.summary)
  if (!summary) {
    lastParseErrorDetail = 'missing "summary"'
    return null
  }

  const keyPoints = Array.isArray(data?.keyPoints)
    ? data.keyPoints.map((k: any) => cleanText(k)).filter((k: string) => k.length > 3).slice(0, 10)
    : []

  return { summary, keyPoints }
}

/**
 * Pull a JSON object out of a model response and validate every card.
 * Returns only the cards that are structurally sound.
 */
export function parseCards(raw: string, deckId: string, page: number): Card[] {
  lastParseErrorDetail = null

  const json = extractJson(raw)
  if (!json) {
    lastParseErrorDetail = 'response contained no JSON object'
    return []
  }

  let data: unknown
  try {
    data = JSON.parse(json)
  } catch (err) {
    lastParseErrorDetail = `JSON syntax error: ${(err as Error).message.slice(0, 120)}`
    return []
  }

  const arr = Array.isArray(data)
    ? data
    : typeof data === 'object' && data !== null && Array.isArray((data as any).cards)
      ? (data as any).cards
      : null

  if (!arr) {
    lastParseErrorDetail = 'JSON object had no "cards" array'
    return []
  }

  const out: Card[] = []
  for (const raw of arr) {
    const card = validateCard(raw, deckId, page)
    if (card) out.push(card)
  }

  if (out.length === 0 && arr.length > 0) {
    lastParseErrorDetail = `${arr.length} cards were all structurally invalid`
  }
  return out
}

/**
 * Locate the first balanced JSON object in a string.
 * Tolerates ```json fences and leading/trailing chatter.
 */
export function extractJson(text: string): string | null {
  const trimmed = text.trim()

  // Fast path: the whole response is JSON.
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const end = findBalancedEnd(trimmed, 0)
    if (end > 0) return trimmed.slice(0, end)
  }

  // Strip markdown fences and retry.
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) {
    const inner = fenced[1].trim()
    const end = findBalancedEnd(inner, 0)
    if (end > 0) return inner.slice(0, end)
  }

  // Scan for an object that ignores braces inside strings.
  const start = trimmed.indexOf('{')
  if (start === -1) return null
  const end = findBalancedEnd(trimmed, start)
  return end > 0 ? trimmed.slice(start, end) : null
}

/** Index just past the balanced closing brace matching the one at `start`. */
function findBalancedEnd(text: string, start: number): number {
  let depth = 0
  let inString = false
  let escaped = false

  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (escaped) {
      escaped = false
      continue
    }
    if (ch === '\\') {
      escaped = true
      continue
    }
    if (ch === '"') {
      inString = !inString
      continue
    }
    if (inString) continue
    if (ch === '{' || ch === '[') depth++
    else if (ch === '}' || ch === ']') {
      depth--
      if (depth === 0) return i + 1
    }
  }
  return -1
}

/** Validate a single card object, returning null if unusable. */
function validateCard(raw: any, deckId: string, page: number): Card | null {
  if (!raw || typeof raw !== 'object') return null

  const type = String(raw.type ?? '').toLowerCase().trim() as CardType
  if (!VALID_TYPES.includes(type)) return null

  const front = cleanText(raw.front)
  const back = cleanText(raw.back)
  if (!front || !back) return null
  // Reject degenerate output like a one-word "question".
  if (front.length < 8 || back.length < 1) return null

  const card: Card = {
    id: randomUUID(),
    deckId,
    type,
    front,
    back,
    ease: newCardState().ease,
    interval: 0,
    reps: 0,
    lapses: 0,
    due: newCardState().due,
    lastReviewed: null,
    sourcePage: page,
  }

  const explanation = cleanText(raw.explanation)
  if (explanation && explanation.length < 400) card.explanation = explanation

  if (type === 'mcq') {
    const options = Array.isArray(raw.options)
      ? raw.options.map((o: any) => cleanText(o)).filter(Boolean)
      : []
    if (options.length < 2) return null

    let idx = Number(raw.correctIndex)
    if (!Number.isInteger(idx) || idx < 0 || idx >= options.length) {
      // Model sometimes returns the answer text instead of an index.
      idx = options.findIndex((o: string) => o.toLowerCase() === back.toLowerCase())
    }
    if (idx < 0) return null

    card.options = options
    card.correctIndex = idx
    card.back = options[idx]
  }

  if (type === 'truefalse') {
    const normalized = back.toLowerCase().replace(/[^a-z]/g, '')
    if (normalized === 'true') card.back = 'True'
    else if (normalized === 'false') card.back = 'False'
  }

  return card
}

function cleanText(v: unknown): string {
  if (v === null || v === undefined) return ''
  return String(v)
    .replace(/\r\n/g, '\n')
    .replace(/\s+/g, ' ')
    .trim()
}
