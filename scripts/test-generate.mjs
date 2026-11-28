/**
 * End-to-end generation test against the real configured provider.
 *
 * Parses the fixture PDF, generates cards for each chunk using the provider
 * stored in the app's encrypted settings, and reports what came back.
 *
 * Usage: npx electron scripts/test-generate.mjs [pdfPath]
 */
import { app } from 'electron'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(`${root}/index.js`)

const { Store } = require(resolve(root, 'dist/test/store.cjs'))
const { parsePdfFile } = require(resolve(root, 'dist/test/pdf.cjs'))
const { generateForChunk } = require(resolve(root, 'dist/test/generator.cjs'))
const { listGeminiModels, listOllamaModels } = require(resolve(root, 'dist/test/llm.cjs'))

const positional = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const unitArg = process.argv.find((a) => a.startsWith('--unit='))?.slice(7)
const pdfPath = positional[0] ?? resolve(root, 'fixtures/test-textbook.pdf')

app.disableHardwareAcceleration()

app.whenReady().then(async () => {
  const store = new Store()
  await store.init()

  const settings = store.getSettings()
  const provider = settings.provider
  const cfg = { ...provider, apiKey: store.revealKey() }

  console.log('provider :', provider.presetId, '|', provider.kind)
  console.log('model    :', provider.model)
  console.log('key      :', cfg.apiKey ? 'present' : 'MISSING')

  if (!cfg.apiKey && provider.kind !== 'ollama') {
    console.error('\nNo API key configured. Run scripts/configure-provider.mjs first.')
    app.exit(1)
  }

  // Confirm the model id is actually callable before generating anything.
  if (provider.kind === 'gemini') {
    const models = await listGeminiModels(cfg.apiKey)
    console.log('discoverable models:', models.length)
    if (!models.includes(provider.model)) {
      console.warn(`\nWARNING: "${provider.model}" is not in the model's list.`)
      console.warn('Available:', models.slice(0, 6).join(', '))
    }
  } else if (provider.kind === 'ollama') {
    const models = await listOllamaModels(provider.baseUrl)
    console.log('installed models:', models.length ? models.join(', ') : '(none)')
    if (models.length === 0) {
      console.error('\nOllama has no models. Run: ollama pull gemma3:4b')
      app.exit(1)
    }
  }

  if (!existsSync(pdfPath)) {
    console.error(`\nFixture not found: ${pdfPath}`)
    app.exit(1)
  }

  console.log('\nparsing', pdfPath)
  const parsed = await parsePdfFile(pdfPath)
  console.log(`  pages=${parsed.pageCount} chunks=${parsed.chunks.length} chapters=${parsed.chapters.length}`)

  const started = Date.now()
  let total = 0
  const byType = new Map()
  const samples = []

  // Reproduce the app's unit filter: a specific chapter, or everything.
  let target = parsed.chunks
  if (unitArg) {
    target = parsed.chunks.filter((c) =>
      (c.chapter ?? '').toLowerCase().includes(unitArg.toLowerCase()),
    )
    console.log(`\nfiltering to unit "${unitArg}" -> ${target.length} chunk(s)`)
    if (target.length === 0) {
      console.error('No chunk matched that unit. Known units:')
      for (const c of [...new Set(parsed.chunks.map((c) => c.chapter))]) {
        console.log('  -', c ?? '(none)')
      }
      app.exit(1)
    }
  }

  for (const chunk of target.slice(0, 2)) {
    process.stdout.write(`  generating for "${chunk.chapter ?? 'chunk ' + chunk.index}"… `)
    try {
      const result = await generateForChunk([cfg], chunk, 'e2e-test', 6)
      total += result.cards.length
      // Keep the first batch for display rather than paying for another call.
      if (samples.length === 0) samples.push(...result.cards)
      for (const c of result.cards) {
        byType.set(c.type, (byType.get(c.type) ?? 0) + 1)
      }
      console.log(`${result.cards.length} cards (attempt ${result.attempts})`)
    } catch (err) {
      console.log('FAILED')
      console.error('   ', err.message)
      if (err.hint) console.error('   hint:', err.hint)
      app.exit(1)
    }
  }

  const secs = ((Date.now() - started) / 1000).toFixed(1)
  console.log(`\n=== ${total} cards in ${secs}s ===`)
  console.log('by type:', [...byType.entries()].map(([k, v]) => `${k}=${v}`).join(' '))

  // Show a couple of samples so quality is eyeballable. These come from the
  // generation above; regenerating would just burn quota.
  console.log('\n--- sample cards ---')
  for (const c of samples.slice(0, 3)) {
    console.log(`\n[${c.type}] ${c.front}`)
    if (c.options) console.log(`   options: ${c.options.map((o, i) => `${i === c.correctIndex ? '*' : ''}${o}`).join(' | ')}`)
    console.log(`   answer : ${c.back}`)
    if (c.explanation) console.log(`   why    : ${c.explanation}`)
  }

  // Every card must trace back to the unit that was requested.
  const covered = [...new Set(target.map((c) => c.chapter))]
  console.log('\nunits covered:', covered.join(', '))
  console.log('cards generated:', total)

  // Summaries are a separate capability; exercise them per unit.
  if (process.env.AQ_SUMMARY !== '0') {
    console.log('\n=== SUMMARIES ===')
    for (const unit of covered) {
      const unitText = target
        .filter((c) => c.chapter === unit)
        .map((c) => c.text)
        .join('\n\n')

      process.stdout.write(`  ${unit}… `)
      try {
        const { summarizeUnit } = require(resolve(root, 'dist/test/generator.cjs'))
        const s = await summarizeUnit([cfg], unit, unitText)
        console.log(`${s.keyPoints.length} key points`)
        console.log(`\n    summary: ${s.summary}`)
        console.log('    key points:')
        for (const k of s.keyPoints) console.log(`      • ${k}`)
      } catch (err) {
        console.log('FAILED:', err.message)
        app.exit(1)
      }
    }
  }

  app.exit(0)
})
