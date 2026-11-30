// Draws the app icons (a green tile with a cream crescent and star) into public/ with no
// dependencies. Run once with `node scripts/make-icons.mjs`; the PNGs are committed.
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const GREEN = [15, 107, 79]
const CREAM = [250, 244, 226]

function crc32(buf) {
  let c
  let crc = 0xffffffff
  for (const byte of buf) {
    c = (crc ^ byte) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

/** `scale` is the size of the drawing relative to the tile; maskable icons keep it inside the safe zone. */
function png(size, scale, rounded) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  const r = size * 0.22
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      let alpha = 255
      if (rounded) {
        const dx = Math.max(r - x, x - (size - 1 - r), 0)
        const dy = Math.max(r - y, y - (size - 1 - r), 0)
        if (dx * dx + dy * dy > r * r) alpha = 0
      }
      // Crescent: a disc minus an offset disc. Star: a small disc at the crescent's mouth.
      const u = ((x + 0.5) / size - 0.5) / scale
      const v = ((y + 0.5) / size - 0.5) / scale
      const inMoon = (u + 0.04) ** 2 + v ** 2 < 0.3 ** 2 && (u - 0.07) ** 2 + (v + 0.02) ** 2 >= 0.26 ** 2
      const inStar = (u - 0.22) ** 2 + (v + 0.02) ** 2 < 0.055 ** 2
      const [pr, pg, pb] = inMoon || inStar ? CREAM : GREEN
      const o = y * (size * 4 + 1) + 1 + x * 4
      raw[o] = pr
      raw[o + 1] = pg
      raw[o + 2] = pb
      raw[o + 3] = alpha
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const out = (name, data) => writeFileSync(new URL(`../public/${name}`, import.meta.url), data)
out('icon-192.png', png(192, 1, true))
out('icon-512.png', png(512, 1, true))
// Maskable: full-bleed background, drawing inside the central 80% safe zone.
out('icon-maskable-512.png', png(512, 0.7, false))
out('apple-touch-icon.png', png(180, 1, false))
out(
  'icon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="rgb(${GREEN})"/><path d="M296 128a128 128 0 1 0 0 256 108 108 0 0 1 0-256z" fill="rgb(${CREAM})"/><circle cx="368" cy="246" r="28" fill="rgb(${CREAM})"/></svg>\n`,
)
