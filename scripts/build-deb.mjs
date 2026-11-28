/**
 * Builds a Debian package without electron-builder's `fpm`.
 *
 * electron-builder ships a Ruby-based fpm that links against libcrypt.so.1,
 * which current Fedora no longer provides. A .deb is only an `ar` archive of
 * three members, so we assemble it directly and skip the Ruby toolchain.
 *
 * Run: node scripts/build-deb.mjs
 */
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  cpSync,
  readdirSync,
  statSync,
} from 'node:fs'
import { resolve, dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createGzip } from 'node:zlib'
import { createHash } from 'node:crypto'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))

const NAME = 'noetic'
const VERSION = pkg.version
const ARCH = 'amd64'
const BUILD_DIR = join(root, 'release', 'deb-build')
const UNPACKED = resolve(root, 'release/linux-unpacked')

if (!existsSync(UNPACKED)) {
  console.error(`[deb] ${UNPACKED} not found. Run: npx electron-builder --linux --dir`)
  process.exit(1)
}

const INSTALL_ROOT = join(BUILD_DIR, 'root')
rmSync(BUILD_DIR, { recursive: true, force: true })
mkdirSync(INSTALL_ROOT, { recursive: true })

/* ------------------------------ file tree ------------------------------- */

const APP_DIR = `/opt/Noetic`

// App payload.
cpSync(UNPACKED, join(INSTALL_ROOT, APP_DIR), {
  recursive: true,
  dereference: true,
})

// Launcher in /usr/bin so `noetic` works from any shell.
const binDir = join(INSTALL_ROOT, 'usr/bin')
mkdirSync(binDir, { recursive: true })
writeFileSync(
  join(binDir, NAME),
  `#!/bin/sh
# Launcher for Noetic
exec "${APP_DIR}/noetic" "$@"
`,
  { mode: 0o755 },
)

// Desktop entry.
const appsDir = join(INSTALL_ROOT, 'usr/share/applications')
mkdirSync(appsDir, { recursive: true })
writeFileSync(
  join(appsDir, `${NAME}.desktop`),
  `[Desktop Entry]
Type=Application
Version=1.0
Name=Noetic
GenericName=Flashcard Generator
Comment=Turn PDF textbooks into flashcards and questions
Exec=${NAME} %U
Icon=${NAME}
Terminal=false
Categories=Education;Study;
Keywords=flashcards;study;pdf;textbook;quiz;education;revision;
StartupNotify=true
StartupWMClass=${NAME}
`,
)

// Icons at the standard hicolor sizes.
const iconSizes = [16, 24, 32, 48, 64, 128, 256, 512]
for (const size of iconSizes) {
  const src = resolve(root, `build/icon-${size}.png`)
  if (!existsSync(src)) continue
  const dir = join(INSTALL_ROOT, `usr/share/icons/hicolor/${size}x${size}/apps`)
  mkdirSync(dir, { recursive: true })
  cpSync(src, join(dir, `${NAME}.png`))
}

/* ----------------------------- size + md5s ----------------------------- */

function dirSize(dir) {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    total += entry.isDirectory() ? dirSize(p) : statSync(p).size
  }
  return total
}

// dpkg records Installed-Size in KiB.
const installedSize = Math.round(dirSize(INSTALL_ROOT) / 1024)

function collectFiles(dir, base = dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...collectFiles(p, base))
    else out.push(relative(base, p))
  }
  return out
}

const files = collectFiles(INSTALL_ROOT).sort()
const md5sums = files
  .map((f) => {
    const hash = createHash('md5')
      .update(readFileSync(join(INSTALL_ROOT, f)))
      .digest('hex')
    return `${hash}  ${f}`
  })
  .join('\n')

/* ------------------------------- control -------------------------------- */

const depends = (pkg.build?.deb?.depends ?? []).join(', ')

const control = `Package: ${NAME}
Version: ${VERSION}
Section: education
Priority: optional
Architecture: ${ARCH}
Installed-Size: ${installedSize}
Maintainer: ${pkg.author.name} <${pkg.author.email}>
Depends: ${depends}
Homepage: ${pkg.homepage}
Description: ${pkg.build.linux.description}
 ${pkg.build.linux.synopsis}
`

const controlDir = join(BUILD_DIR, 'control')
mkdirSync(controlDir, { recursive: true })
writeFileSync(join(controlDir, 'control'), control)
writeFileSync(join(controlDir, 'md5sums'), `${md5sums}\n`)

/* ------------------------------- archive ------------------------------- */

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts })
  if (r.status !== 0) {
    console.error(`[deb] ${cmd} ${args.join(' ')} failed (${r.status})`)
    process.exit(1)
  }
}

// Deterministic tar: fixed owner, sorted names, no timestamps beyond mtime=0.
const TAR_OPTS = [
  '--sort=name',
  '--owner=0',
  '--group=0',
  '--numeric-owner',
  '--mtime=@0',
  '--pax-option=exthdr.name=%d/PaxHeaders/%f,delete=atime,delete=ctime',
]

// control.tar.gz
run('tar', [
  ...TAR_OPTS,
  '-cf',
  join(BUILD_DIR, 'control.tar'),
  '-C',
  controlDir,
  '.',
])

// data.tar.xz
run('tar', [
  ...TAR_OPTS,
  '-cJf',
  join(BUILD_DIR, 'data.tar.xz'),
  '-C',
  INSTALL_ROOT,
  '.',
])

// Compress control with gzip in-stream to avoid an intermediate tar.gz file.
{
  const fs = await import('node:fs')
  await new Promise((done, fail) => {
    const gz = createGzip({ level: 9 })
    const src = fs.createReadStream(join(BUILD_DIR, 'control.tar'))
    const dst = fs.createWriteStream(join(BUILD_DIR, 'control.tar.gz'))
    src.pipe(gz).pipe(dst)
    dst.on('close', done)
    dst.on('error', fail)
    src.on('error', fail)
  })
}

// debian-binary must be uncompressed and exactly "2.0".
writeFileSync(join(BUILD_DIR, 'debian-binary'), '2.0\n')

const outFile = resolve(root, `release/${NAME}_${VERSION}_${ARCH}.deb`)
rmSync(outFile, { force: true })
run('ar', [
  'rc',
  outFile,
  join(BUILD_DIR, 'debian-binary'),
  join(BUILD_DIR, 'control.tar.gz'),
  join(BUILD_DIR, 'data.tar.xz'),
])

console.log(`[deb] wrote ${outFile}`)
console.log(`[deb] installed size: ${installedSize} KiB, ${files.length} files`)
