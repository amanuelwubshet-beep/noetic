/**
 * Adds or updates a fallback provider using the encrypted store.
 *
 * Keys come from the environment and are sealed with Electron safeStorage;
 * nothing is written to source or a plaintext file.
 *
 * Usage:
 *   AQ_PROVIDER_KEY=... AQ_PRESET=groq npx electron scripts/configure-fallback.mjs
 */
import { app } from 'electron'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(`${root}/index.js`)

const key = process.env.AQ_PROVIDER_KEY ?? ''
const presetId = process.env.AQ_PRESET ?? 'groq'

if (!key) {
  console.error('Set AQ_PROVIDER_KEY.')
  app.exit(1)
}

app.disableHardwareAcceleration()

const { Store } = require(resolve(root, 'dist/test/store.cjs'))
const { presetById } = require(resolve(root, 'dist/test/presets.cjs'))

const preset = presetById(presetId)
if (!preset) {
  console.error(`Unknown preset "${presetId}"`)
  app.exit(1)
}

app.whenReady().then(async () => {
  const store = new Store()
  await store.init()

  const current = store.getSettings()
  const fallbacks = [...(current.fallbacks ?? [])]

  const entry = {
    kind: preset.transport,
    presetId: preset.id,
    baseUrl: preset.baseUrl,
    model: process.env.AQ_MODEL || preset.model,
    apiKey: key,
    temperature: current.provider.temperature,
  }

  const existing = fallbacks.findIndex((f) => f.presetId === preset.id)
  if (existing >= 0) fallbacks[existing] = entry
  else fallbacks.push(entry)

  await store.saveSettings({ ...current, fallbacks })

  // Read back through the public accessor to confirm what was persisted.
  const after = store.getSettings()
  console.log('chain order :', [after.provider.presetId, ...after.fallbacks.map((f) => f.presetId)].join(' -> '))
  console.log('added       :', preset.label, `(${preset.id})`)
  console.log('model       :', entry.model)
  console.log('key stored  :', store.revealKey(preset.id) ? 'yes (encrypted)' : 'NO')
  console.log('store       :', app.getPath('userData'))
  app.exit(0)
})
