/**
 * Seeds a deck of cards authored offline, bypassing the AI provider.
 *
 * This exists so the app is usable when no provider quota is available: the
 * cards are written through the same Store the app uses, so they appear in the
 * library, study mode, progress and every export format exactly as if the
 * model had produced them.
 *
 * Usage: npx electron scripts/seed-deck.mjs
 */
import { app } from 'electron'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(`${root}/index.js`)

const { Store } = require(resolve(root, 'dist/test/store.cjs'))
const { parsePdfFile } = require(resolve(root, 'dist/test/pdf.cjs'))

app.disableHardwareAcceleration()

/**
 * Cards for the fixture textbook's Unit 1, written against the actual passage
 * text so they stay faithful to the source.
 */
const UNIT_1 = {
  name: 'Unit 1: The Scientific Method',
  summary:
    'Unit 1 describes how scientists build reliable knowledge. It begins with observation, which must be described using measurable quantities rather than impressions. A hypothesis turns that observation into a testable prediction, and an experiment is designed so that exactly one variable changes while everything else is held constant. Controls provide the baseline against which any effect is judged. Results are analysed statistically before any conclusion is drawn, and a conclusion must follow from the data without claiming more than was actually measured. Peer review and replication are what ultimately make a finding trustworthy rather than merely convincing.',
  keyPoints: [
    'Observation must be recorded with measurable quantities, not impressions.',
    'A hypothesis is a testable statement that predicts an outcome.',
    'Experiments vary exactly one variable so the cause of an effect is identifiable.',
    'Controls supply a baseline against which the observed effect is measured.',
    'Statistical analysis precedes any conclusion drawn from results.',
    'A conclusion may not claim more than the data supports.',
    'Peer review and replication are what make a finding trustworthy.',
  ],
  cards: [
    {
      type: 'flashcard',
      front: 'What is the first step of the scientific method?',
      back: 'Observation, recorded using measurable quantities rather than impressions.',
      explanation:
        'The process begins with careful observation; vague impressions cannot be tested or repeated.',
    },
    {
      type: 'flashcard',
      front: 'What is a hypothesis, and what must it be?',
      back: 'A testable statement that predicts an outcome.',
      explanation:
        'A hypothesis must be capable of being disproved by an experiment, otherwise it proves nothing.',
    },
    {
      type: 'mcq',
      front: 'Why is an experiment designed to change only one variable at a time?',
      back: 'So the effect observed can be attributed to that single variable',
      options: [
        'To make the experiment finish more quickly',
        'So the effect observed can be attributed to that single variable',
        'To reduce the amount of data that must be recorded',
        'To allow more variables to be tested simultaneously',
      ],
      correctIndex: 1,
      explanation:
        'Changing one variable at a time isolates it as the cause of any difference in the results.',
    },
    {
      type: 'mcq',
      front: 'What is the role of a control in an experiment?',
      back: 'It provides a baseline against which the effect is judged',
      options: [
        'It eliminates the need to repeat trials',
        'It proves the hypothesis is correct',
        'It provides a baseline against which the effect is judged',
        'It ensures the results are statistically significant',
      ],
      correctIndex: 2,
      explanation:
        'A control shows what happens when the tested factor is absent, giving something to compare against.',
    },
    {
      type: 'truefalse',
      front: 'Statistical analysis of results happens after a conclusion has been drawn.',
      back: 'False',
      explanation:
        'The sequence is results first, then statistical analysis, and only then a conclusion.',
    },
    {
      type: 'truefalse',
      front: 'A valid conclusion may state more than the data actually supports.',
      back: 'False',
      explanation:
        'A conclusion must follow from the evidence and must not overstate what was measured.',
    },
    {
      type: 'shortanswer',
      front: 'What two mechanisms make a scientific finding trustworthy?',
      back: 'Peer review and replication.',
      explanation:
        'Independent review catches errors, and replication shows the result survives repetition.',
    },
    {
      type: 'fillblank',
      front: 'Observation must be described with ______ quantities rather than impressions.',
      back: 'Observation must be described with measurable quantities rather than impressions.',
      explanation: 'Impressionistic descriptions cannot be repeated, compared or tested.',
    },
    {
      type: 'fillblank',
      front: 'A ______ is a testable statement that predicts an outcome.',
      back: 'A hypothesis is a testable statement that predicts an outcome.',
      explanation: 'It must be possible to disprove a hypothesis for the test to be meaningful.',
    },
  ],
}

function newCard(deckId, spec, page) {
  return {
    id: randomUUID(),
    deckId,
    type: spec.type,
    front: spec.front,
    back: spec.back,
    options: spec.options,
    correctIndex: spec.correctIndex,
    explanation: spec.explanation,
    sourcePage: page,
    ease: 2.5,
    interval: 0,
    reps: 0,
    lapses: 0,
    due: new Date().toISOString(),
    lastReviewed: null,
  }
}

app.whenReady().then(async () => {
  const store = new Store()
  await store.init()

  const fixture = resolve(root, 'fixtures/test-units.pdf')
  let page = 1
  let chapters = []
  try {
    const parsed = await parsePdfFile(fixture)
    page = parsed.chunks[0]?.page ?? 1
    chapters = parsed.chapters
  } catch (err) {
    console.error('fixture parse failed:', err.message)
  }

  const deckId = randomUUID()
  const cards = UNIT_1.cards.map((c) => newCard(deckId, c, page))

  const deck = {
    id: deckId,
    title: 'The Scientific Method (offline deck)',
    sourceFile: fixture,
    createdAt: new Date().toISOString(),
    units: [
      {
        name: UNIT_1.name,
        number: 1,
        kind: 'unit',
        pageStart: page,
        pageEnd: page + 1,
        summary: UNIT_1.summary,
        keyPoints: UNIT_1.keyPoints,
        cardCount: cards.length,
      },
    ],
    cards,
    generator: 'seeded offline',
  }

  await store.upsertDeck(deck)

  const byType = {}
  for (const c of cards) byType[c.type] = (byType[c.type] ?? 0) + 1

  console.log('deck id   :', deckId)
  console.log('title     :', deck.title)
  console.log('unit      :', UNIT_1.name)
  console.log('cards     :', cards.length)
  console.log('by type   :', Object.entries(byType).map(([k, v]) => `${k}=${v}`).join(' '))
  console.log('key points:', UNIT_1.keyPoints.length)
  console.log('summary   :', UNIT_1.summary.length, 'chars')
  console.log('store     :', app.getPath('userData'))
  void chapters
  app.exit(0)
})
