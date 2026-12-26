import { palette } from './palette.js'
import { catalogDetails, searchCatalog } from './catalogs.js'

// Keep catalog requests explicit. Do not retain previews or make audio requests.
let last = 0
const cache = new Map()
async function request(endpoint, args) {
  const url = `https://itunes.apple.com/${endpoint}?${new URLSearchParams(args)}`
  if (cache.has(url)) return cache.get(url)
  if (Date.now() - last < 700)
    await new Promise((r) => setTimeout(r, 700 - (Date.now() - last)))
  last = Date.now()
  const response = await fetch(url, {
    signal: AbortSignal.timeout(11000),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })
  if (!response.ok) throw Error('目录服务暂时不可用')
  const { results } = await response.json()
  const data = results.map(
    ({
      collectionName,
      collectionId,
      artistName,
      releaseDate,
      trackCount,
      primaryGenreName,
      collectionViewUrl,
      artworkUrl100,
      trackName,
      trackTimeMillis,
      wrapperType,
    }) => ({
      collectionName,
      collectionId,
      artistName,
      releaseDate,
      trackCount,
      primaryGenreName,
      collectionViewUrl,
      artworkUrl100,
      trackName,
      trackTimeMillis,
      wrapperType,
    }),
  )
  if (cache.size > 40) cache.clear()
  cache.set(url, data)
  return data
}
const text = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\s]+/gu, '')
export async function search(term, source = 'apple', region = 'auto') {
  if (source !== 'apple') return searchCatalog(term, source)
  const country =
    region !== 'auto'
      ? region
      : /\p{Script=Hiragana}|\p{Script=Katakana}/u.test(term)
        ? 'JP'
        : /\p{Script=Han}/u.test(term)
          ? 'TW'
          : /\p{Script=Hangul}/u.test(term)
            ? 'KR'
            : 'US'
  const query = (country) =>
    request('search', { term, entity: 'album', country, limit: 40 })
  const rows = await query(country)
  if (
    region === 'auto' &&
    !rows.some((r) => r.collectionName && text(r.collectionName) === text(term))
  ) {
    const other = await query(country === 'US' ? 'TW' : 'US').catch(() => [])
    return ranked([
      ...new Map([...rows, ...other].map((r) => [r.collectionId, r])).values(),
    ])
  }
  return ranked(rows)
  function ranked(rows) {
    return rows
      .filter(
        (r) =>
          r.collectionName &&
          r.artistName &&
          r.collectionId &&
          r.collectionViewUrl?.startsWith('https://music.apple.com/'),
      )
      .sort((a, b) => score(b) - score(a))
      .slice(0, 18)
  }
  function score(row) {
    return (
      Number(text(row.collectionName) === text(term)) * 4 +
      Number(row.trackCount > 2) * 2 +
      Number(text(row.collectionName).includes(text(term)))
    )
  }
}
export function storeArt(url) {
  return typeof url === 'string' &&
    /^https:\/\/is\d+(-ssl)?\.mzstatic\.com\/image\/thumb\//.test(url)
    ? url
    : undefined
}
// One CDN edge may be unavailable even when the rest of the site is online.
// Keep the exact artwork path; fall back to the catalog thumbnail last.
export async function loadArtwork(image, src) {
  const candidates = [src]
  if (storeArt(src)) {
    const alternate = src.replace(
      /^https:\/\/is\d+(-ssl)?\./,
      src.startsWith('https://is2-ssl.')
        ? 'https://is1-ssl.'
        : 'https://is2-ssl.',
    )
    candidates.push(alternate, src.replace('/600x600bb.', '/100x100bb.'))
  }
  for (const url of new Set(candidates)) {
    let timer
    try {
      image.src = url
      await Promise.race([
        image.decode(),
        new Promise((_, reject) => {
          timer = setTimeout(reject, candidates.length > 1 ? 5000 : 10000)
        }),
      ])
      return image
    } catch {
      // Don't overwrite a newer selection on a reused image element.
      if (image.getAttribute('src') !== url) return null
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}
export function badge(url) {
  const link = document.createElement('a')
  link.href = url
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.className = 'store-badge'
  const img = new Image()
  img.alt = 'Listen on Apple Music ↗'
  img.src =
    'https://toolbox.marketingtools.apple.com/api/badges/listen-on-apple-music/badge/en-us?size=250x83'
  link.append(img)
  return link
}
async function colors(src, rank) {
  if (!src) return
  const im = new Image()
  im.crossOrigin = 'anonymous'
  im.src = src
  try {
    await Promise.race([
      im.decode(),
      new Promise((_, reject) => setTimeout(reject, 5500)),
    ])
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 60
    const ctx = canvas.getContext('2d')
    ctx.drawImage(im, 0, 0, 60, 60)
    const bytes = ctx
      .getImageData(0, 0, 60, 60)
      .data.filter((_, i) => i % 4 !== 3)
    const { bg, ink, number, accent } = palette({ rank }, bytes)
    return { bg, ink, number, accent }
  } catch {
    return undefined
  }
}
export async function albumFor(result, previous) {
  const {
    collectionName: title,
    artistName: artist,
    collectionId: id,
    collectionViewUrl: url,
    trackCount,
    primaryGenreName: genre,
    releaseDate,
    artworkUrl100,
  } = result
  const same = previous.title === title && previous.artist === artist
  const base = {
    rank: previous.rank,
    title,
    artist,
    review: same ? previous.review : '',
    picks: same ? previous.picks : [],
  }
  if (result.catalog) {
    const detail = await catalogDetails(result)
    return {
      ...base,
      ...detail,
      theme: await colors(detail.remoteCover, previous.rank),
    }
  }
  const storeCover = storeArt(artworkUrl100)?.replace(
    /100x100bb\./,
    '600x600bb.',
  )
  const country = url.split('/')[3].toUpperCase()
  const [songs, theme] = await Promise.all([
    request(
      'lookup',
      country === 'US' && trackCount <= 100
        ? { id, entity: 'song', limit: 100 }
        : { id, entity: 'song', country, limit: 200 },
    )
      .catch(() =>
        request('lookup', { id, entity: 'song', country, limit: 100 }),
      )
      .catch(() => []),
    colors(storeCover, previous.rank),
  ])
  const tracks = songs
    .filter((t) => t.wrapperType === 'track' && t.collectionId === id)
    .map((t) => ({
      title: t.trackName,
      duration: t.trackTimeMillis ? t.trackTimeMillis / 1000 : undefined,
    }))
  const duration =
    tracks.length &&
    tracks.length === trackCount &&
    tracks.every((t) => t.duration)
      ? Math.round(tracks.reduce((sum, t) => sum + t.duration, 0))
      : undefined
  return {
    ...base,
    theme,
    storeCover,
    override: {
      url,
      genre,
      trackCount,
      date: releaseDate?.slice(0, 10),
      duration,
      source: 'iTunes Search API',
      sourceId: String(id),
      tracks,
    },
  }
}
