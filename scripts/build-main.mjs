/**
 * Bundles the Electron main + preload entry points with esbuild.
 *
 * pdfjs-dist needs to stay external because it resolves a worker and WASM
 * asset relative to its own package location at runtime.
 */
import { build } from 'esbuild'
import { cp, mkdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = resolve(root, 'dist')
const isDev = process.env.NODE_ENV === 'development'

await rm(resolve(dist, 'main'), { recursive: true, force: true })
await rm(resolve(dist, 'preload'), { recursive: true, force: true })
await mkdir(resolve(dist, 'main'), { recursive: true })
await mkdir(resolve(dist, 'preload'), { recursive: true })

const common = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: isDev,
  minify: !isDev,
  external: ['electron', 'archiver', 'node:sqlite'],
  logLevel: 'info',
  define: {
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production'),
  },
}

// pdfjs is kept external (its dynamic worker/WASM loading doesn't survive
// bundling), then rewritten to the copy we place beside the bundle.
const pdfAlias = {
  name: 'pdfjs-alias',
  setup(b) {
    b.onResolve({ filter: /^pdfjs-dist\/legacy\/build\/pdf(\.worker)?\.mjs$/ }, (args) => ({
      path: resolve(dist, 'main', args.path.endsWith('worker.mjs') ? 'pdf.worker.mjs' : 'pdf.mjs'),
      external: true,
    }))
  },
}

await build({
  ...common,
  plugins: [pdfAlias],
  entryPoints: [resolve(root, 'src/main/main.ts')],
  outfile: resolve(dist, 'main/main.js'),
})

await build({
  ...common,
  entryPoints: [resolve(root, 'src/preload/preload.ts')],
  outfile: resolve(dist, 'preload/preload.js'),
})

/**
 * pdfjs-dist ships a legacy build whose dynamic imports esbuild can't follow.
 * Copy the pieces it needs next to the bundle so `await import(...)` resolves.
 */
const pdfjsBuilds = [
  ['pdfjs-dist/legacy/build/pdf.mjs', 'main/pdf.mjs'],
  ['pdfjs-dist/legacy/build/pdf.worker.mjs', 'main/pdf.worker.mjs'],
]

for (const [from, to] of pdfjsBuilds) {
  const src = resolve(root, 'node_modules', from)
  if (!existsSync(src)) {
    console.warn(`[build] missing ${from}; pdf parsing may fail at runtime`)
    continue
  }
  await cp(src, resolve(dist, to))
}

// Standard 14 fonts: without these, pdfjs warns and text metrics can drift,
// which would corrupt the word-gap heuristic used to rebuild lines.
const fontsDir = resolve(root, 'node_modules/pdfjs-dist/standard_fonts')
if (existsSync(fontsDir)) {
  await cp(fontsDir, resolve(dist, 'main/standard_fonts'), { recursive: true })
}

console.log('[build] main + preload bundled')
