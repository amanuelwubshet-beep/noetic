/**
 * CommonJS `require` for the bundled main process.
 *
 * The bundle targets CJS, where `import.meta.url` is empty, so `createRequire`
 * needs a real path. In Electron's main process `__filename` always exists.
 */
import { createRequire } from 'node:module'

declare const __filename: string | undefined

export const nodeRequire: NodeRequire =
  typeof __filename !== 'undefined'
    ? createRequire(__filename)
    : createRequire(`${process.cwd()}/index.js`)
