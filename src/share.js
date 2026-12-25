import './share.css'
import { storeArt } from './search.js'
import { remoteArt } from './catalogs.js'

const family = '"Inter Tight Variable", "Microsoft YaHei", sans-serif'
const rank = (n) => String(n).padStart(2, '0')
const variants = [
  [1080, 1350],
  [1080, 1920],
  [1920, 1080],
]

const isOnline = (src) => Boolean(storeArt(src) || remoteArt(src))
// Never taint a printable canvas: online artwork must be CORS-readable.
async function loadCover(src, allowed = false) {
  if (!src) return null
  try {
    const url = new URL(src, document.baseURI)
    if (
      url.origin !== location.origin &&
      !(allowed && isOnline(src)) &&
      !/^data:image\/(webp|jpeg|png);base64,/.test(src)
    )
      return null
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.src = url.href
    await Promise.race([
      img.decode(),
      new Promise((_, reject) => setTimeout(reject, 10000)),
    ])
    return img
  } catch {
    return null
  }
}

function lines(ctx, text, w) {
  const out = []
  let line = ''
  for (const token of String(text).match(
    /\n|[\p{Script=Latin}\p{N}’'-]+[.,:!?]?|./gu,
  ) || []) {
    if (token === '\n') {
      out.push(line)
      line = ''
      continue
    }
    if (line && ctx.measureText(line + token).width > w) {
      out.push(line.trimEnd())
      line = ''
    }
    if (!line && !token.trim()) continue
    if (ctx.measureText(token).width <= w) {
      line += token
      continue
    }
    for (const letter of token) {
      if (line && ctx.measureText(line + letter).width > w) {
        out.push(line)
        line = ''
      }
      line += letter
    }
  }
  if (line) out.push(line)
  return out
}

function license(url) {
  const match = String(url).match(
    /creativecommons.org\/(?:licenses|publicdomain)\/([^/]+)\/([\d.]+)/i,
  )
  return match ? `CC ${match[1].toUpperCase()} ${match[2]}` : url
}

function paint(canvas, albums, current, year, photos, annual) {
  const { width: W, height: H } = canvas
  const c = canvas.getContext('2d')
  const landscape = W > H,
    tall = H === 1920
  const a = albums[current],
    { bg, ink, number } = a.theme
  c.fillStyle = bg
  c.fillRect(0, 0, W, H)
  c.fillStyle = ink
  c.textBaseline = 'alphabetic'
  const font = (size, weight, mono) => {
    c.font = `${weight} ${size}px ${mono ? 'monospace' : family}`
    c.letterSpacing = `${size * (mono ? 0.02 : weight >= 800 ? -0.025 : 0)}px`
  }
  // Each block shrinks independently before wrapping to a bounded number of lines.
  function block(
    text,
    x,
    y,
    w,
    h,
    size,
    weight = 800,
    leading = 1.14,
    mono = false,
  ) {
    if (!text) return 0
    let rows
    do {
      font(size, weight, mono)
      rows = lines(c, text, w)
      if (rows.length * leading * size <= h || size <= 12) break
      size -= 1
    } while (true)
    const lineH = size * leading,
      limit = Math.max(1, Math.floor(h / lineH))
    if (rows.length > limit) {
      rows.length = limit
      let last = Array.from(rows[limit - 1])
      while (last.length && c.measureText(last.join('') + '…').width > w)
        last.pop()
      rows[limit - 1] = last.join('') + '…'
    }
    rows.forEach((line, i) =>
      c.fillText(line, x, y + size * 0.86 + i * lineH, w),
    )
    return rows.length * lineH
  }
  function sleeve(i, x, y, s) {
    const img = photos[i]
    if (!img) {
      c.save()
      c.globalAlpha = 0.13
      c.fillRect(x, y, s, s)
      c.restore()
      block(
        rank(albums[i].rank),
        x + s * 0.08,
        y + s * 0.08,
        s * 0.84,
        s * 0.84,
        s * 0.55,
        900,
      )
      return
    }
    const scale = s / Math.max(img.naturalWidth, img.naturalHeight)
    const w = img.naturalWidth * scale,
      h = img.naturalHeight * scale
    c.drawImage(img, x + (s - w) / 2, y + (s - h) / 2, w, h)
  }
  c.strokeStyle = ink
  for (let r = 5; r < 22; r += 5) {
    c.beginPath()
    c.lineWidth = 3
    c.arc(73, 66, r, 0, Math.PI * 2)
    c.stroke()
  }
  block('LISTENING ARCHIVE', 107, 48, 560, 50, 36)
  c.textAlign = 'right'
  block(
    `MY YEAR IN ALBUMS  /  ${year}`,
    W - 52,
    52,
    420,
    44,
    24,
    600,
    1.2,
    true,
  )
  c.textAlign = 'left'
  c.fillRect(52, 111, W - 104, 2)
  const licensed = (annual ? albums : [a]).filter((item) => item.license)
  if (licensed.length) {
    const source = licensed.every((item) => /blocsonic/i.test(item.source))
      ? 'blocSonic  ·  '
      : ''
    const licenses = [
      ...new Set(licensed.map((item) => license(item.license))),
    ].join('  /  ')
    const owner = annual ? 'Covers: credited artists' : `Cover: ${a.artist}`
    const illustrations = licensed
      .filter((item) => item.illustration)
      .map((item) => ` · ${item.title}: illustration by ${item.illustration}`)
      .join('')
    block(
      `${owner}  ·  ${source}${licenses}${illustrations}`,
      52,
      H - 49,
      W - 104,
      45,
      18,
      500,
    )
  }
  if (!annual) {
    const size = landscape ? 790 : tall ? 816 : 632
    const x = landscape ? 292 : W - 52 - size,
      y = landscape ? 166 : tall ? 201 : 153
    c.fillStyle = number
    font(landscape ? 407 : tall ? 334 : 409, 900)
    c.letterSpacing = tall ? '0px' : '-15px'
    if (tall) {
      rank(a.rank)
        .split('')
        .forEach((digit, i) => c.fillText(digit, 31, y + 270 + 238 * i, x - 26))
    } else {
      c.fillText(rank(a.rank), 30, y + size * 0.56, x - 35)
    }
    c.fillStyle = ink
    sleeve(current, x, y, size)
    const textX = landscape ? 1150 : 52,
      w = W - 52 - textX
    let top = landscape ? 195 : y + size + (tall ? 96 : 37)
    const info = [a.date?.slice(0, 4), a.genre].filter(Boolean).join('  /  ')
    const titleH = landscape ? 293 : tall ? 260 : 153
    top +=
      block(
        a.title,
        textX,
        top,
        w,
        titleH,
        landscape ? 110 : tall ? 122 : 96,
        850,
        1.03,
      ) + 8
    top +=
      block(a.artist, textX, top, w, tall ? 128 : 78, tall ? 65 : 47, 520) +
      (tall ? 43 : 19)
    if (info)
      top +=
        block(info.toUpperCase(), textX, top, w, 60, 23, 600, 1.24, true) +
        (tall ? 49 : 23)
    block(
      a.review,
      textX,
      top,
      w,
      H - 78 - top,
      tall ? 39 : landscape ? 31 : 29,
      450,
      1.55,
    )
    return
  }
  function caption(i, x, y, w, h, large) {
    const item = albums[i],
      n = large ? 42 : 31,
      offset = n * 1.38
    font(n, 900)
    c.fillText(rank(item.rank), x, y + n * 0.86, offset - 7)
    const t = block(
      item.title,
      x + offset,
      y,
      w - offset,
      h * 0.58,
      large ? 33 : 24,
      820,
      1.07,
    )
    block(
      item.artist,
      x + offset,
      y + t + 4,
      w - offset,
      h * 0.42 - 4,
      large ? 24 : 20,
      480,
      1.1,
    )
  }
  if (landscape) {
    block('TOP', 45, 137, 426, 201, 186, 900, 1)
    c.fillStyle = number
    block('10', 35, 302, 426, 295, 288, 900, 1)
    c.fillStyle = ink
  } else {
    block('TOP 10', 45, 129, 535, tall ? 200 : 142, tall ? 158 : 139, 900, 1)
    c.fillStyle = number
    c.textAlign = 'right'
    block(String(year), W - 52, 129, 410, 200, tall ? 158 : 139, 900, 1)
    c.textAlign = 'left'
    c.fillStyle = ink
  }
  const start = landscape ? 501 : 52,
    top = landscape ? 151 : tall ? 375 : 293
  const s = (W - 52 - start - 40) / 3
  for (let i = 0; i < 3; i++) {
    const x = start + i * (s + 20)
    sleeve(i, x, top, s)
    caption(i, x, top + s + 13, s, landscape ? 92 : 81, true)
  }
  for (let i = 3; i < albums.length; i++) {
    const j = i - 3
    if (tall) {
      const x = 52 + (j % 2) * 502,
        y = 831 + Math.floor(j / 2) * 250
      sleeve(i, x, y, 215)
      caption(i, x + 231, y, 245, 156, false)
    } else {
      const count = landscape ? 7 : 4
      const width = (W - 104 - 20 * (count - 1)) / count
      const x = 52 + (j % count) * (width + 20),
        y = landscape ? 697 : 697 + Math.floor(j / count) * 298
      sleeve(i, x, y, width)
      caption(i, x, y + width + 9, width, landscape ? 70 : 57, false)
    }
  }
}

export function share(albums, index, year) {
  const panel = document.createElement('dialog')
  panel.className = 'poster-panel'
  panel.setAttribute('aria-labelledby', 'poster-heading')
  panel.innerHTML = `<div class="poster-layout">
    <div class="poster-preview"><canvas aria-label="Poster preview"></canvas></div>
    <div class="poster-options">
      <div class="poster-heading"><h2 id="poster-heading">Share</h2><button class="poster-close" aria-label="Close">×</button></div>
      <div class="poster-types"><button aria-pressed="true">Single album</button><button aria-pressed="false">Annual Top 10</button></div>
      <label>Image size<select>${variants.map(([w, h]) => `<option>${w} × ${h}</option>`).join('')}</select></label>
      <label class="cover-rights" hidden><input type="checkbox"><span>使用网络封面<br><em>我确认有权将本张海报中的网络封面用于导出。</em></span></label>
      <div class="poster-actions"><button class="poster-download">Save PNG ↓</button><button class="poster-copy">Copy image</button><button class="poster-send">Share ↗</button></div>
      <small role="status"></small>
    </div></div>`
  const $ = (selector) => panel.querySelector(selector)
  const canvas = $('canvas'),
    status = $('small'),
    select = $('select')
  const copy = $('.poster-copy'),
    save = $('.poster-download'),
    send = $('.poster-send')
  const types = [...panel.querySelectorAll('.poster-types button')]
  copy.hidden =
    !navigator.clipboard?.write ||
    !window.ClipboardItem ||
    ClipboardItem.supports?.('image/png') === false
  send.hidden = true
  const rights = $('.cover-rights'),
    consent = rights.querySelector('input')
  const cached = new Map()
  const fonts = Promise.all(
    [450, 520, 600, 800, 850, 900].map((w) =>
      document.fonts.load(`${w} 40px ${family}`),
    ),
  ).catch(() => {})
  let annual = false,
    id = 0,
    file
  async function render() {
    const request = ++id
    const included = albums.map((a, i) => annual || i === index)
    rights.hidden = !albums.some((a, i) => included[i] && isOnline(a.cover))
    const photos = Promise.all(
      albums.map(async (a, i) => {
        if (!included[i] || (isOnline(a.cover) && !consent.checked)) return null
        if (cached.has(a.cover)) return cached.get(a.cover)
        const img = await loadCover(a.cover, consent.checked)
        if (img) cached.set(a.cover, img)
        return img
      }),
    )
    status.textContent = 'Preparing PNG…'
    copy.disabled = save.disabled = send.disabled = true
    try {
      const [imgs] = await Promise.all([photos, fonts, document.fonts.ready])
      if (request !== id) return
      ;[canvas.width, canvas.height] = variants[select.selectedIndex]
      paint(canvas, albums, index, year, imgs, annual)
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, 'image/png'),
      )
      if (request !== id) return
      if (!blob) throw Error('PNG encoding failed')
      file = new File(
        [blob],
        `archive-${year}-${annual ? 'top10' : rank(albums[index].rank)}.png`,
        { type: 'image/png' },
      )
      send.hidden = !(
        navigator.share && navigator.canShare?.({ files: [file] })
      )
      copy.disabled = save.disabled = send.disabled = false
      const missing = albums.filter(
        (a, i) =>
          included[i] && !imgs[i] && (!isOnline(a.cover) || consent.checked),
      )
      status.textContent = [
        !rights.hidden && !consent.checked
          ? '未启用网络封面，暂以排名代替。'
          : '',
        missing.length
          ? `Missing artwork · ${missing.map((a) => rank(a.rank)).join('、')} 无法加载，已用排名代替。`
          : '',
      ]
        .filter(Boolean)
        .join(' ')
    } catch {
      if (request === id)
        status.textContent = 'Could not render. Check the cover files.'
    }
  }
  types.forEach(
    (button, i) =>
      (button.onclick = () => {
        if (annual !== Boolean(i)) consent.checked = false
        annual = Boolean(i)
        types.forEach((b) =>
          b.setAttribute('aria-pressed', String(b === button)),
        )
        render()
      }),
  )
  select.onchange = render
  consent.onchange = render
  save.onclick = () => {
    const link = document.createElement('a')
    const url = URL.createObjectURL(file)
    link.href = url
    link.download = file.name
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  copy.onclick = async () => {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': file }),
      ])
      status.textContent = 'Image copied.'
    } catch {
      status.textContent = 'Copy unavailable. Use Save PNG.'
    }
  }
  send.onclick = async () => {
    try {
      await navigator.share({ files: [file], title: 'Listening Archive' })
    } catch (error) {
      if (error.name !== 'AbortError') save.click()
    }
  }
  $('.poster-close').onclick = () => panel.close()
  panel.onclick = (event) => {
    if (event.target === panel) panel.close()
  }
  panel.onclose = () => {
    id++
    panel.remove()
  }
  document.body.append(panel)
  panel.showModal()
  render()
}
