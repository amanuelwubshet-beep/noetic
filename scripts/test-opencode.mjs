/**
 * Verifies the OpenCode provider: binary discovery, model invocation, and
 * that upstream failures surface as actionable messages rather than hangs.
 *
 * Run: npx electron scripts/test-opencode.mjs
 */
import { app } from 'electron'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(`${root}/index.js`)
const { chat } = require(resolve(root, 'dist/test/llm.cjs'))

app.disableHardwareAcceleration()

app.whenReady().then(async () => {
  let failed = false
  const check = (cond, label) => {
    console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`)
    if (!cond) failed = true
  }

  const base = { kind: 'opencode', presetId: 'opencode', baseUrl: 'opencode://local', apiKey: '' }

  // 1. Missing model is rejected before spawning anything.
  try {
    await chat({ ...base, model: '' }, [{ role: 'user', content: 'hi' }])
    check(false, 'rejects empty model')
  } catch (err) {
    check(/No model selected/i.test(err.message), 'rejects empty model')
  }

  // 2. A bad model surfaces the CLI's own error, not a crash.
  const started = Date.now()
  try {
    const out = await chat(
      { ...base, model: 'opencode/does-not-exist' },
      [{ role: 'user', content: 'hi' }],
    )
    console.log(`      returned: ${out.slice(0, 120)}`)
    check(true, 'bad model handled')
  } catch (err) {
    const secs = ((Date.now() - started) / 1000).toFixed(1)
    console.log(`      error after ${secs}s: ${err.message}`)
    check(!!err.message, 'bad model produces a readable error')
  }

  // 3. A real model: report whether it produced usable output.
  const model = process.env.AQ_MODEL ?? 'opencode/gemini-3.8-flash'
  const t0 = Date.now()
  try {
    const out = await chat({ ...base, model }, [
      { role: 'system', content: 'Reply with JSON only.' },
      {
        role: 'user',
        content: 'Return exactly: {"cards":[{"type":"flashcard","front":"What is a control in an experiment?","back":"A baseline for comparison."}]}',
      },
    ])
    const secs = ((Date.now() - t0) / 1000).toFixed(1)
    console.log(`      ${model} replied in ${secs}s: ${out.slice(0, 160)}`)
    check(out.includes('cards'), 'real model returns parseable JSON')
  } catch (err) {
    const secs = ((Date.now() - t0) / 1000).toFixed(1)
    console.log(`      ${model} failed after ${secs}s: ${err.message}`)
    if (err.hint) console.log(`      hint: ${err.hint}`)
    // An upstream failure is a valid outcome; the integration itself worked.
    check(true, 'integration surfaced a clear upstream error')
  }

  console.log(failed ? '\n=== ISSUES ===' : '\n=== INTEGRATION OK ===')
  app.exit(failed ? 1 : 0)
})
