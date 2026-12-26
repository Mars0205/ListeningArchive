import { badge, loadArtwork } from './search.js'
import '@fontsource-variable/inter-tight'
import '@fontsource/anton/latin-400.css'
import './style.css'
import { edit, load, resolve } from './editor.js'
let config = load(),
  year = config.year,
  albums = config.albums.map(resolve)
import { dial, reduced } from './dial.js'
import { share } from './share.js'
const $ = (s) => document.querySelector(s),
  pad = (i) => String(i).padStart(2, '0')
function node(tag, text, cls) {
  const el = document.createElement(tag)
  if (text != null) el.textContent = text
  if (cls) el.className = cls
  return el
}
function cover(a) {
  const im = new Image()
  im.alt = `${pad(a.rank)} — ${a.title} · ${a.artist}`
  im.draggable = false
  const fallback = () => {
    const tile = node('span', pad(a.rank), 'missing')
    tile.style.background = a.theme.number
    tile.alt = im.alt
    return tile
  }
  if (!a.cover) return fallback()
  loadArtwork(im, a.cover).then((loaded) => {
    if (!loaded) im.replaceWith(fallback())
  })
  return im
}
function link(text, url) {
  const el = node('a', text)
  el.href = url
  el.target = '_blank'
  el.rel = 'noopener noreferrer'
  return el
}
const dialog = $('#overview')
$('#index').onclick = () => dialog.showModal()
$('.bar button').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
function renderIndex() {
  $('.year').textContent = year
  $('.bar strong').textContent = `${year} — My Year in Albums`
  $('.grid').replaceChildren()
  $('#credits').replaceChildren()
  for (const [i, a] of albums.entries()) {
    const btn = node('button'),
      line = node('div')
    line.append(
      node('b', pad(a.rank)),
      node('strong', a.title),
      node('span', a.artist),
    )
    btn.append(cover(a), line)
    btn.onclick = () => {
      dialog.close()
      focusAlbum(i)
      window.scrollTo(0, 0)
    }
    $('.grid').append(btn)
    if (a.store) {
      const store = badge(a.url)
      store.onclick = (e) => e.stopPropagation()
      btn.append(store)
    }
    if (a.license?.startsWith('https://creativecommons.org/')) {
      const credit = node('span')
      credit.append(
        link(
          `${a.artist} — ${a.title}${a.illustration ? ` · Illustration: ${a.illustration}` : ''}`,
          a.url,
        ),
        ' · ',
        link(
          'CC ' + a.license.split('/').slice(4, 6).join(' ').toUpperCase(),
          a.license,
        ),
      )
      $('#credits').append(credit)
    }
  }
  if ($('#credits').children.length)
    $('#credits').prepend(
      'Artwork © respective artists · ' +
        [...new Set(albums.filter((a) => a.license).map((a) => a.source))].join(
          ' / ',
        ),
    )
}
renderIndex()
if ($('#edit'))
  $('#edit').onclick = () =>
    edit(config, current, (updated, selected) => {
      config = updated
      year = updated.year
      albums = config.albums.map(resolve)
      renderIndex()
      document.querySelectorAll('.thumb').forEach((button, i) => {
        const item = cover(albums[i])
        button.replaceChildren(item)
        button.setAttribute('aria-label', item.alt)
      })
      if (selected === current) show(current, 1)
      else focusAlbum(selected)
      window.scrollTo(0, 0)
    })
// Measure the actual figures: rank 10 must fit as well as 01 on narrow screens.
function fitRank() {
  const box = $('.rank'),
    sleeve = $('.sleeve').getBoundingClientRect()
  const width = sleeve.left - box.offsetLeft
  box.style.scale = `${(width * 1.055) / box.offsetWidth} 1`
}
new ResizeObserver(fitRank).observe($('.art'))
document.fonts.ready.then(fitRank)
let current = -1
$('#share').onclick = () => share(albums, current, year)
function show(i, dir) {
  const a = albums[i],
    motion = current !== -1 && !reduced.matches
  current = i
  for (const [name, value] of Object.entries(a.theme))
    document.documentElement.style.setProperty('--' + name, value)
  $('.progress b').textContent = pad(a.rank)
  $('.progress span').style.setProperty('--progress', a.rank * 10 + '%')
  $('.stage').classList.toggle('extended', a.title.length > 19)
  const art = $('.sleeve'),
    old = art.lastElementChild,
    im = cover(a)
  art.replaceChildren(im)
  const rank = $('.rank')
  rank.textContent = pad(i + 1)
  fitRank()
  const info = $('article'),
    title = node('h1', a.title),
    artist = node('div', a.artist, 'artist')
  const length = Array.from(a.title).reduce(
    (n, c) => n + (/[^\x00-\xff]/.test(c) ? 1.75 : 1),
    0,
  )
  title.style.setProperty(
    '--size',
    length > 32 ? 3.2 : length > 17 ? 4 : length > 9 ? 5.1 : 6.6,
  )
  const eyebrow = node(
    'div',
    i === 0 ? 'Album of the year' : 'My year in albums',
    'eyebrow',
  )
  eyebrow.prepend(node('span', '✳︎'))
  const details = node('div', null, 'details')
  for (const text of [
    a.date?.slice(0, 4),
    a.genre,
    a.trackCount && `${a.trackCount} tracks`,
    a.duration && `${Math.round(a.duration / 60)} min`,
  ])
    if (text) details.append(node('span', text))
  info.replaceChildren(eyebrow, title, artist, details)
  if (a.review) info.append(node('p', a.review))
  if (a.picks?.length) {
    const picks = node('div', null, 'picks')
    picks.append(node('b', 'On repeat'))
    for (const t of a.picks) picks.append(node('span', t))
    info.append(picks)
  }
  if (a.store) info.append(badge(a.url))
  else if (a.url) {
    const source = link('↗', a.url)
    source.setAttribute('aria-label', '查看发行信息')
    source.title = a.source || 'Album details'
    artist.append(source)
  }
  if (!motion) return
  const ease = 'cubic-bezier(.19,.78,.22,1)'
  function enter(el, x, y, duration, delay = 0) {
    el.animate(
      [
        { opacity: 0, transform: `translate(${dir * x}%,${dir * y}%)` },
        { opacity: 1, transform: 'translate(0,0)' },
      ],
      { duration, delay, easing: ease, fill: 'backwards' },
    )
  }
  if (old) {
    old.getAnimations().forEach((x) => x.cancel())
    art.prepend(old)
    const exit = old.animate(
      [
        { opacity: 1 },
        {
          opacity: 0,
          transform: `translateX(${-dir * 16}%) rotate(${-dir * 3}deg)`,
        },
      ],
      { duration: 325, easing: ease, fill: 'forwards' },
    )
    exit.onfinish = () => old.remove()
  }
  enter(im, 23, 0, 510)
  enter(rank, 0, 18, 465)
  ;[...info.children].forEach((el, j) => enter(el, 6, 0, 355, j * 32))
}
const focusAlbum = dial(albums.map(cover), show)
