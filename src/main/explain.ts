/**
 * Worked solutions for questions the student got wrong. The model is asked to
 * show the method, not just restate the answer. The result is saved on the card
 * so each question only costs one request.
 */
import { chatWithFailover, type ChatMessage } from './llm'
import type { Card, ProviderConfig } from '../shared/types'

const SYSTEM_PROMPT = `You are a patient tutor for Grade 11 students.
You will get one multiple-choice question and its correct answer.
Show how to reach the answer, step by step:
- For a calculation: write the formula, substitute the numbers with units, and give the final result with its unit.
- For a concept: explain the reasoning in short numbered steps.
End with one sentence naming the mistake students usually make here.
Use plain text, no markdown headings, and keep it under 180 words.`

export async function explainCard(
  cfgs: ProviderConfig[],
  subject: string,
  card: Card,
): Promise<string> {
  const options = (card.options ?? [])
    .map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`)
    .join('\n')
  const correct =
    card.correctIndex !== undefined && card.options
      ? card.options[card.correctIndex]
      : card.back

  const lines = [
    `Subject: ${subject}`,
    `Question: ${card.front}`,
    options ? `Options:\n${options}` : '',
    `Correct answer: ${correct}`,
    card.sourcePage !== undefined ? `Textbook page: ${card.sourcePage}` : '',
    'Show how to get this answer.',
  ].filter(Boolean)

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: lines.join('\n') },
  ]

  const { text } = await chatWithFailover(cfgs, messages)
  return text.trim()
}
