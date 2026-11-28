/** Builds a standalone CJS bundle of the PDF module for headless testing. */
import { build } from 'esbuild'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const common = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['electron'],
  logLevel: 'error',
}

const pdfjsAlias = {
  name: 'pdfjs-alias',
  setup(b) {
    b.onResolve({ filter: /^pdfjs-dist\/legacy\/build\/pdf(\.worker)?\.mjs$/ }, (args) => ({
      path: resolve(root, 'node_modules/pdfjs-dist/legacy/build', args.path.split('/').pop()),
      external: true,
    }))
  },
}

await build({
  ...common,
  plugins: [pdfjsAlias],
  entryPoints: [resolve(root, 'src/main/pdf.ts')],
  outfile: resolve(root, 'dist/test/pdf.cjs'),
})

await build({
  ...common,
  entryPoints: [resolve(root, 'src/main/generator.ts')],
  outfile: resolve(root, 'dist/test/generator.cjs'),
})

await build({
  ...common,
  entryPoints: [resolve(root, 'src/main/exporter.ts')],
  outfile: resolve(root, 'dist/test/exporter.cjs'),
})

await build({
  ...common,
  entryPoints: [resolve(root, 'src/shared/presets.ts')],
  outfile: resolve(root, 'dist/test/presets.cjs'),
})

await build({
  ...common,
  entryPoints: [resolve(root, 'src/main/store.ts')],
  outfile: resolve(root, 'dist/test/store.cjs'),
})

await build({
  ...common,
  entryPoints: [resolve(root, 'src/main/llm.ts')],
  outfile: resolve(root, 'dist/test/llm.cjs'),
})

console.log('[build] test bundles written')
