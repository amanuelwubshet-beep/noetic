/**
 * Generates the application icon set from a single vector source.
 * Run: node scripts/make-icon.mjs
 */
import { writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(root, 'build')
mkdirSync(out, { recursive: true })

// The Noetic logo is the source of truth. build/logo-source.png is kept by hand;
// when it exists, the icon files are left alone so builds never replace the logo.
if (existsSync(resolve(out, 'logo-source.png'))) {
  console.log('make-icon: keeping the logo in build/ (logo-source.png)')
  process.exit(0)
}

/** Rounded-square gradient background with a graduation cap, drawn by hand. */
function rasterize(size) {
  const px = Buffer.alloc(size * size * 4)

  const r = size * 0.22 // corner radius
  const inset = size * 0.02

  // Palette: indigo -> violet, matching the app's accent gradient.
  const c1 = [99, 102, 241]
  const c2 = [124, 58, 237]

  const inRounded = (x, y) => {
    const min = inset
    const max = size - inset
    if (x < min || y < min || x > max || y > max) return false
    const cx = Math.min(Math.max(x, min + r), max - r)
    const cy = Math.min(Math.max(y, min + r), max - r)
    const dx = x - cx
    const dy = y - cy
    return dx * dx + dy * dy <= r * r + 0.5
  }

  // Gradual diagonal blend.
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      if (!inRounded(x + 0.5, y + 0.5)) {
        px[i + 3] = 0
        continue
      }
      const t = (x / size) * 0.45 + (y / size) * 0.55
      px[i] = c1[0] + (c2[0] - c1[0]) * t
      px[i + 1] = c1[1] + (c2[1] - c1[1]) * t
      px[i + 2] = c1[2] + (c2[2] - c1[2]) * t
      px[i + 3] = 255
    }
  }

  // Mortarboard cap, drawn white, centred.
  const white = [255, 255, 255]
  const cx = size / 2
  const cy = size * 0.44
  const halfW = size * 0.29
  const capH = size * 0.11

  const put = (x, y) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return
    const i = (Math.floor(y) * size + Math.floor(x)) * 4
    if (px[i + 3] === 0) return
    // Blend onto the gradient rather than replacing it.
    for (let k = 0; k < 3; k++) {
      px[i + k] = px[i + k] * 0.12 + white[k] * 0.88
    }
  }

  // Diamond: |x-cx|/halfW + |y-cy|/capH <= 1
  for (let y = Math.floor(cy - capH - 2); y <= cy + capH + 2; y++) {
    for (let x = Math.floor(cx - halfW - 2); x <= cx + halfW + 2; x++) {
      const d = Math.abs(x - cx) / halfW + Math.abs(y - cy) / capH
      if (d <= 1) put(x, y)
    }
  }

  // Base of the cap: a trapezoid below the diamond.
  const baseTop = cy + capH * 0.75
  const baseH = size * 0.15
  const baseHalfTop = size * 0.19
  const baseHalfBot = size * 0.13
  for (let y = baseTop; y < baseTop + baseH; y++) {
    const t = (y - baseTop) / baseH
    const halfWHere = baseHalfTop + (baseHalfBot - baseHalfTop) * t
    for (let x = cx - halfWHere; x <= cx + halfWHere; x++) {
      // Leave a small notch in the middle to read as a separate block.
      put(x, y)
    }
  }

  return px
}

/* ------------------------------ PNG writer ------------------------------ */

function crc32(buf) {
  let c
  const table = crc32.table || (crc32.table = (() => {
    const t = new Int32Array(256)
    for (let n = 0; n < 256; n++) {
      c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      t[n] = c
    }
    return t
  })())
  let crc = -1
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff]
  return (crc ^ -1) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

/** Encode raw RGBA pixels into a PNG buffer. */
function buildPng(size, px) {
  const stride = size * 4 + 1
  const raw = Buffer.alloc(stride * size)
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0 // filter: none
    px.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4)
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // colour type: RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function writePng(path, size, px) {
  const png = buildPng(size, px)
  writeFileSync(path, png)
  return png.length
}

/* --------------------------- Windows .ico ------------------------------- */

/**
 * Build a multi-resolution .ico. Each entry stores a full PNG blob (allowed
 * since Vista), so the directory's byte offset/length must describe the PNG
 * data itself, not the on-disk sidecar PNG we also write.
 */
function writeIco(path, sizes) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type: icon
  header.writeUInt16LE(sizes.length, 4)

  const entries = []
  const blobs = []
  let offset = 6 + sizes.length * 16

  for (const size of sizes) {
    const png = buildPng(size, rasterize(size))
    const e = Buffer.alloc(16)
    e[0] = size >= 256 ? 0 : size // width  (0 means 256)
    e[1] = size >= 256 ? 0 : size // height
    e[2] = 0 // palette size
    e[3] = 0 // reserved
    e.writeUInt16LE(1, 4) // colour planes
    e.writeUInt16LE(32, 6) // bits per pixel
    e.writeUInt32LE(png.length, 8) // byte length of the image
    e.writeUInt32LE(offset, 12) // offset to the image
    entries.push(e)
    blobs.push(png)
    offset += png.length
  }

  writeFileSync(path, Buffer.concat([header, ...entries, ...blobs]))
}

const sizes = [16, 24, 32, 48, 64, 128, 256, 512]

// Linux / generic PNG.
writePng(`${out}/icon.png`, 512, rasterize(512))
console.log('wrote build/icon.png (512)')

for (const s of [16, 32, 48, 64, 128, 256]) {
  writePng(`${out}/icon-${s}.png`, s, rasterize(s))
}
console.log('wrote build/icon-{16,32,48,64,128,256}.png')

writeIco(`${out}/icon.ico`, sizes)
console.log('wrote build/icon.ico')
