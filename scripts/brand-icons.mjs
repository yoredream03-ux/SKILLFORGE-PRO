#!/usr/bin/env node
/**
 * Brand icon generator — Android launcher/splash + web/PWA icons.
 *
 * The redesign's mark is an ember-gradient tile with a white sparkle (see
 * src/app/Brand.tsx). This environment has no ImageMagick/librsvg, so the
 * artwork is rasterised here with a tiny supersampled renderer and written as
 * PNG. Colours are derived from the same OKLCH tokens as the app, so the
 * native shell cannot drift from the web theme again.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { deflateSync } from 'node:zlib'

const ROOT = process.cwd()
const RES = join(ROOT, 'android/app/src/main/res')

/* --------------------------------------------------------------- colour */

function oklchToHex(L, C, hDeg) {
  const h = (hDeg * Math.PI) / 180
  const a = C * Math.cos(h)
  const b = C * Math.sin(h)
  const l = L + 0.3963377774 * a + 0.2158037573 * b
  const m = L - 0.1055613458 * a - 0.0638541728 * b
  const s = L - 0.0894841775 * a - 1.291485548 * b
  const cube = (value) => value ** 3
  const rgb = [
    4.0767416621 * cube(l) - 3.3077115913 * cube(m) + 0.2309699292 * cube(s),
    -1.2684380046 * cube(l) + 2.6097574011 * cube(m) - 0.3413193965 * cube(s),
    -0.0041960863 * cube(l) - 0.7034186147 * cube(m) + 1.707614701 * cube(s),
  ]
  return rgb.map((value) => {
    const c = Math.max(0, Math.min(1, value))
    const srgb = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055
    return Math.round(srgb * 255)
  })
}

const css = readFileSync(join(ROOT, 'src/styles/index.css'), 'utf8')
const darkBlock = css.slice(css.indexOf('.dark {'), css.indexOf('.dark {') + 6000)
const token = (name) =>
  new RegExp(`--${name}:\\s*oklch\\(([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)\\)`).exec(darkBlock)
const parse = (name) => {
  const match = token(name)
  return match ? oklchToHex(Number(match[1]), Number(match[2]), Number(match[3])) : null
}

const OBSIDIAN = parse('background') ?? [9, 9, 16]
const EMBER = parse('primary') ?? [245, 178, 92]
const EMBER_DEEP = parse('ember-deep') ?? [168, 60, 40]
const WHITE = [247, 244, 240]

/* ---------------------------------------------------------------- canvas */

function canvas(width, height, rgba = [0, 0, 0, 0]) {
  const pixels = Buffer.alloc(width * height * 4)
  for (let i = 0; i < width * height; i += 1) {
    pixels[i * 4] = rgba[0]
    pixels[i * 4 + 1] = rgba[1]
    pixels[i * 4 + 2] = rgba[2]
    pixels[i * 4 + 3] = rgba[3]
  }
  return { width, height, pixels }
}

const SAMPLES = 4

function roundedRect(x, y, left, top, size, radius) {
  const cx = Math.min(Math.max(x, left + radius), left + size - radius)
  const cy = Math.min(Math.max(y, top + radius), top + size - radius)
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2
}

/** 4-point sparkle, point-up, alternating outer/inner radius. */
function sparkle(x, y, cx, cy, outer) {
  const inner = outer * 0.26
  const points = []
  for (let i = 0; i < 8; i += 1) {
    const radius = i % 2 === 0 ? outer : inner
    const angle = -Math.PI / 2 + (i * Math.PI) / 4
    points.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius])
  }
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i]
    const [xj, yj] = points[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function blend(image, index, rgb, alpha) {
  const a = alpha / 255
  const inv = 1 - a
  const dst = index * 4
  image.pixels[dst] = Math.round(rgb[0] * a + image.pixels[dst] * inv)
  image.pixels[dst + 1] = Math.round(rgb[1] * a + image.pixels[dst + 1] * inv)
  image.pixels[dst + 2] = Math.round(rgb[2] * a + image.pixels[dst + 2] * inv)
  image.pixels[dst + 3] = Math.round(255 * a + image.pixels[dst + 3] * inv)
}

function mix(from, to, t) {
  return from.map((value, i) => Math.round(value + (to[i] - value) * t))
}

/** Ember tile (rounded rect or circle) with the white sparkle. */
function drawMark(image, left, top, size, { circle = false, radiusRatio = 0.24, sparkleScale = 0.52 } = {}) {
  const radius = circle ? size / 2 : size * radiusRatio
  const cx = left + size / 2
  const cy = top + size / 2
  for (let y = Math.floor(top); y < Math.ceil(top + size); y += 1) {
    for (let x = Math.floor(left); x < Math.ceil(left + size); x += 1) {
      if (x < 0 || y < 0 || x >= image.width || y >= image.height) continue
      let tileHits = 0
      let sparkHits = 0
      for (let sy = 0; sy < SAMPLES; sy += 1) {
        for (let sx = 0; sx < SAMPLES; sx += 1) {
          const px = x + (sx + 0.5) / SAMPLES
          const py = y + (sy + 0.5) / SAMPLES
          const inTile = circle
            ? (px - cx) ** 2 + (py - cy) ** 2 <= radius ** 2
            : roundedRect(px, py, left, top, size, radius)
          if (!inTile) continue
          tileHits += 1
          if (sparkle(px, py, cx, cy, size * sparkleScale * 0.5)) sparkHits += 1
        }
      }
      const total = SAMPLES * SAMPLES
      if (tileHits === 0) continue
      const t = Math.min(1, Math.max(0, (x - left + (y - top)) / (size * 2)))
      blend(image, y * image.width + x, mix(EMBER, EMBER_DEEP, t), (tileHits / total) * 255)
      if (sparkHits > 0) blend(image, y * image.width + x, WHITE, (sparkHits / total) * 255)
    }
  }
}

/* ------------------------------------------------------------------ PNG */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

function png(image) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(image.width, 0)
  header.writeUInt32BE(image.height, 4)
  header[8] = 8
  header[9] = 6
  const raw = Buffer.alloc((image.width * 4 + 1) * image.height)
  for (let y = 0; y < image.height; y += 1) {
    raw[y * (image.width * 4 + 1)] = 0
    image.pixels.copy(raw, y * (image.width * 4 + 1) + 1, y * image.width * 4, (y + 1) * image.width * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function save(relativePath, image) {
  const path = join(ROOT, relativePath)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, png(image))
}

/* -------------------------------------------------------------- targets */

const DENSITIES = [
  ['mdpi', 1],
  ['hdpi', 1.5],
  ['xhdpi', 2],
  ['xxhdpi', 3],
  ['xxxhdpi', 4],
]

for (const [density, scale] of DENSITIES) {
  const size = Math.round(48 * scale)
  const square = canvas(size, size)
  drawMark(square, 0, 0, size, { radiusRatio: 0.22 })
  save(`android/app/src/main/res/mipmap-${density}/ic_launcher.png`, square)

  const round = canvas(size, size)
  drawMark(round, 0, 0, size, { circle: true, sparkleScale: 0.48 })
  save(`android/app/src/main/res/mipmap-${density}/ic_launcher_round.png`, round)

  // Adaptive foreground: transparent, mark kept inside the 66/108 safe zone.
  const adaptive = Math.round(108 * scale)
  const foreground = canvas(adaptive, adaptive)
  const inset = adaptive * 0.18
  drawMark(foreground, inset, inset, adaptive - inset * 2, { radiusRatio: 0.24, sparkleScale: 0.52 })
  save(`android/app/src/main/res/mipmap-${density}/ic_launcher_foreground.png`, foreground)
}

// Splash: obsidian field with the mark centred, matching the app's first paint.
function splash(width, height) {
  const image = canvas(width, height, [...OBSIDIAN, 255])
  const size = Math.round(Math.min(width, height) * 0.26)
  drawMark(image, (width - size) / 2, (height - size) / 2, size, { radiusRatio: 0.24 })
  return image
}

const SPLASHES = [
  ['drawable/splash.png', 480, 320],
  ['drawable-land-mdpi/splash.png', 480, 320],
  ['drawable-land-hdpi/splash.png', 800, 480],
  ['drawable-land-xhdpi/splash.png', 1280, 720],
  ['drawable-land-xxhdpi/splash.png', 1600, 960],
  ['drawable-land-xxxhdpi/splash.png', 1920, 1280],
  ['drawable-port-mdpi/splash.png', 320, 480],
  ['drawable-port-hdpi/splash.png', 480, 800],
  ['drawable-port-xhdpi/splash.png', 720, 1280],
  ['drawable-port-xxhdpi/splash.png', 960, 1600],
  ['drawable-port-xxxhdpi/splash.png', 1280, 1920],
]
for (const [path, width, height] of SPLASHES) save(`android/app/src/main/res/${path}`, splash(width, height))

/* Web/PWA icons — same mark, same tokens. */
for (const [path, size] of [
  ['public/icon-192.png', 192],
  ['public/icon-512.png', 512],
  ['public/apple-touch-icon.png', 180],
  ['public/favicon-32.png', 32],
]) {
  const image = canvas(size, size)
  drawMark(image, 0, 0, size, { radiusRatio: 0.22 })
  save(path, image)
}

// Maskable icons must be full-bleed: platform masks the outer 20% away.
{
  const size = 512
  const image = canvas(size, size, [...EMBER_DEEP, 255])
  const inset = size * 0.08
  drawMark(image, inset, inset, size - inset * 2, { radiusRatio: 0.18, sparkleScale: 0.44 })
  save('public/icon-maskable-512.png', image)
}

console.log(
  `icons written · obsidian #${OBSIDIAN.map((v) => v.toString(16).padStart(2, '0')).join('')} · ember #${EMBER.map((v) => v.toString(16).padStart(2, '0')).join('')}`,
)
