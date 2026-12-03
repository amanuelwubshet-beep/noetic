#!/usr/bin/env node
/**
 * One-command Noetic setup. Cross-platform; no platform-specific shell needed.
 *
 *   npm run setup            (or: node scripts/setup/setup.mjs)
 *
 * Installs dependencies, applies the electron-builder patch, builds, and packages
 * a ready-to-install artifact for THIS platform into ./release:
 *   Windows  -> Noetic Setup <v>.exe  (NSIS installer, + portable)
 *   Linux    -> Noetic <v>.AppImage   (+ .deb)
 *   macOS    -> .dmg (best-effort)
 *
 * On a supported machine you do NOT need to build at all: just run the
 * prebuilt installer from the GitHub release.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'

function run(cmd, args) {
  console.log(`\n==> ${cmd} ${args.join(' ')}`)
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' })
  if (r.status !== 0) {
    console.error(`\nSetup failed at: ${cmd} ${args.join(' ')}`)
    process.exit(r.status ?? 1)
  }
}

console.log(`Noetic ${pkg.version} one-command setup (${process.platform}/${process.arch})`)

// 1. Dependencies
run(npm, ['ci'])

// 2. electron-builder NSIS patch (native uninstaller extraction; no Wine needed)
run(process.execPath, [resolve(root, 'scripts/patch-electron-builder.mjs')])

// 3. Build renderer + main + preload
run(npm, ['run', 'build'])

// 4. Package a convenient installer for this platform
if (process.platform === 'win32') {
  run(npx, ['electron-builder', '--win'])
} else if (process.platform === 'darwin') {
  run(npx, ['electron-builder', '--mac'])
} else {
  run(npx, ['electron-builder', '--linux', 'AppImage', 'deb'])
  // Noetic's own deb extras (best-effort)
  run(process.execPath, [resolve(root, 'scripts/build-deb.mjs')])
}

console.log('\n==> Done. Installer artifacts are in ./release')
console.log('    No build needed to install a prebuilt artifact from the GitHub release.')
