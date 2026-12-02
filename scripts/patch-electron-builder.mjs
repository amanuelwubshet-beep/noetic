#!/usr/bin/env node
/**
 * Local patch for electron-builder's NSIS target.
 *
 * On non-Windows hosts, electron-builder normally spawns Wine to extract the
 * NSIS uninstaller from the freshly compiled installer. electron-builder ships
 * a pure-JS `UninstallerReader` that parses the PE/NSIS overlay natively; this
 * patch makes it always use that, so `electron-builder --win` works on Linux
 * without a working Wine installation. No effect on Windows builds.
 *
 * Run after `npm ci`. Idempotent.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = resolve(root, 'node_modules/app-builder-lib/out/targets/nsis/NsisTarget.js')

if (!existsSync(target)) {
  console.error('NsisTarget.js not found — run `npm ci` first.')
  process.exit(1)
}

const src = readFileSync(target, 'utf8')
const anchor = '// TODO: remove workaround when wine is fully upgraded to 11\n        if ((0, macosVersion_1.isMacOsCatalina)()) {'
const patched = '// PATCH: extract NSIS uninstaller natively, no Wine required.\n        if (true || (0, macosVersion_1.isMacOsCatalina)()) {'

if (src.includes(patched)) {
  console.log('electron-builder NSIS patch already applied.')
} else if (src.includes(anchor)) {
  writeFileSync(target, src.replace(anchor, patched))
  console.log('electron-builder NSIS patch applied.')
} else {
  console.error('Anchor not found in NsisTarget.js; patch not applied (electron-builder version drift?).')
  process.exit(1)
}
