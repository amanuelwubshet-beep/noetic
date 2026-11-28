/**
 * One-off helper: saves provider settings into the app's encrypted store.
 *
 * The API key is passed via the AQ_PROVIDER_KEY environment variable and is
 * sealed with Electron safeStorage (libsecret on Linux, DPAPI on Windows).
 * Nothing is written to source code or a plaintext file.
 *
 * Usage:
 *   AQ_PROVIDER_KEY=... AQ_PRESET=gemini AQ_MODEL=gemini-3.5-flash \
 *     npx electron scripts/configure-provider.mjs
 */
import { app } from 'electron'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(`${root}/index.js`)

const key = process.env.AQ_PROVIDER_KEY ?? ''
const presetId = process.env.AQ_PRESET ?? 'gemini'

if (!key) {
  console.error('Set AQ_PROVIDER_KEY to the API key.')
  app.exit(1)
}

app.disableHardwareAcceleration()

// Presets live in the shared module; load it through the test bundle so we
// don't have to compile the renderer.
const { PRESETS, presetById } = require(resolve(root, 'dist/test/presets.cjs'))
const { Store } = require(resolve(root, 'dist/test/store.cjs'))

const preset = presetById(presetId)
if (!preset) {
  console.error(`Unknown preset "${presetId}". Known: ${PRESETS.map((p) => p.id).join(', ')}`)
  app.exit(1)
}

app.whenReady().then(async () => {
  const store = new Store()
  await store.init()

  const current = store.getSettings()
  const saved = await store.saveSettings({
    ...current,
    provider: {
      kind: preset.transport,
      presetId: preset.id,
      baseUrl: preset.baseUrl,
      model: process.env.AQ_MODEL || preset.model,
      apiKey: key,
      temperature: current.provider.temperature,
    },
  })

  console.log(`preset     : ${preset.label} (${preset.id})`)
  console.log(`model      : ${saved.provider.model}`)
  console.log(`store      : ${app.getPath('userData')}`)
  console.log('key stored : encrypted via safeStorage')
  app.exit(0)
})
