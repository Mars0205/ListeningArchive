import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
execFileSync(
  process.execPath,
  ['scripts/fetch.mjs', ...process.argv.slice(2)],
  { stdio: 'inherit' },
)
const albums = JSON.parse(readFileSync('src/catalog.json'))
const hex = (rgb) =>
  '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
function lum(color) {
  const [r, g, b] = color
    .slice(1)
    .match(/../g)
    .map((v) => {
      const n = parseInt(v, 16) / 255
      return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
    })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a, b) {
  const x = lum(a) + 0.05,
    y = lum(b) + 0.05
  return Math.max(x / y, y / x)
}
function hsl(h, s, l) {
  const a = s * Math.min(l, 1 - l)
  return hex(
    [0, 8, 4].map((n) => {
      const k = (n + h / 30) % 12
      return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))
    }),
  )
}
async function theme(album) {
  let data
  try {
    if (album.cover)
      data = await sharp('public/' + album.cover)
        .resize(60, 60, { fit: 'contain', background: '#ffffff' })
        .flatten({ background: '#ffffff' })
        .toColourspace('srgb')
        .raw()
        .toBuffer()
  } catch {
    console.warn('Invalid cover:', album.cover)
    album.cover = null
  }
  if (!data) data = Buffer.from([228, 92, 62])
  const bins = new Map()
  for (let i = 0; i < data.length; i += 3) {
    const rgb = [...data.subarray(i, i + 3)],
      key = rgb.map((v) => v >> 5).join('')
    let bin = bins.get(key) ?? { count: 0, sum: [0, 0, 0] }
    bin.count++
    rgb.forEach((v, j) => (bin.sum[j] += v))
    bins.set(key, bin)
  }
  const colors = Array.from(bins.values(), ({ count, sum }) => {
    const rgb = sum.map((v) => v / count),
      range = Math.max(...rgb) - Math.min(...rgb)
    return { rgb, count, range, color: hex(rgb) }
  }).sort((a, b) => b.count - a.count)
  const dominant = colors[0],
    secondary =
      colors.find((c) =>
        c.rgb.some((v, i) => Math.abs(v - dominant.rgb[i]) > 70),
      ) ?? dominant
  const vivid = colors.reduce((a, b) =>
    a.range * Math.sqrt(a.count) > b.range * Math.sqrt(b.count) ? a : b,
  )
  const [r, g, b] = vivid.rgb,
    d = vivid.range,
    max = Math.max(r, g, b)
  const h =
    d < 15
      ? (album.rank * 137) % 360
      : ((max === r
          ? (g - b) / d
          : max === g
            ? 2 + (b - r) / d
            : 4 + (r - g) / d) *
          60 +
          360) %
        360
  const dark =
    colors.reduce((v, c) => v + c.count * lum(c.color), 0) / (data.length / 3) <
    0.19
  const overrides = album.theme ?? {}
  for (const value of Object.values(overrides))
    if (!/^#[0-9a-f]{6}$/i.test(value)) throw Error('Use #rrggbb theme colors')
  const bg = overrides.bg ?? hsl(h, 0.38, dark ? 0.14 : 0.91),
    night = lum(bg) < 0.18
  const fallback = night ? '#ffffff' : '#000000',
    safe = (c, min) => (contrast(c, bg) >= min ? c : fallback)
  const ink = safe(overrides.ink ?? hsl(h, 0.18, night ? 0.96 : 0.08), 4.5)
  const number = overrides.number ?? hsl(h, 0.76, night ? 0.69 : 0.42)
  return {
    bg,
    ink,
    number: contrast(number, bg) > 1.6 ? number : ink,
    accent: safe(overrides.accent ?? hsl(h, 0.78, night ? 0.78 : 0.31), 4.5),
    dominant: dominant.color,
    secondary: secondary.color,
    vivid: vivid.color,
    muted: hsl(h, 0.14, 0.55),
    light: hsl(h, 0.3, 0.97),
    dark: hsl(h, 0.2, 0.1),
  }
}
for (const album of albums) album.theme = await theme(album)
writeFileSync('src/edition.json', JSON.stringify(albums, null, 2))
