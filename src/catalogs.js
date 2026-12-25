// Alternative catalogs only request JSON metadata and front artwork, never audio.
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const archiveId = /^[\w.-]+$/
const cache = new Map()
let nextMB = 0
async function json(url) {
  if (cache.has(url)) return cache.get(url)
  if (url.startsWith('https://musicbrainz.org/')) {
    const start = Math.max(Date.now(), nextMB)
    nextMB = start + 1100
    await new Promise((done) => setTimeout(done, start - Date.now()))
  }
  const response = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) throw Error(String(response.status))
  const data = await response.json()
  if (cache.size >= 32) cache.delete(cache.keys().next().value)
  cache.set(url, data)
  return data
}
const quote = (term) => '"' + term.replace(/["\\]/g, '\\$&') + '"'
const normal = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\s]+/gu, '')
const mb = 'https://musicbrainz.org/ws/2/release/'
const ia = 'https://archive.org/'
export function remoteArt(src) {
  if (typeof src !== 'string') return
  if (
    /^https:\/\/coverartarchive\.org\/release\/[a-f0-9-]{36}\/front-(250|500|1200)$/i.test(
      src,
    )
  )
    return src
  if (
    /^https:\/\/archive\.org\/(services\/img\/[\w.-]+|download\/[\w.-]+\/[\w.%()+-]+\.(?:png|jpe?g|webp))$/i.test(
      src,
    )
  )
    return src
}
async function queryMB(term) {
  const params = new URLSearchParams({
    query: `release:${quote(term)} AND status:official`,
    fmt: 'json',
    limit: 60,
  })
  const { releases } = await json(mb + '?' + params)
  const seen = new Set(),
    rows = []
  for (const r of releases) {
    const artist = r['artist-credit']
      ?.map((c) => (c.name || c.artist?.name || '') + (c.joinphrase || ''))
      .join('')
    if (!artist || !r.title || !uuid.test(r.id)) continue
    const key = [
      r['release-group']?.id || r.id,
      r.title,
      r['track-count'],
      r.disambiguation,
    ].join('|')
    if (seen.has(key)) continue
    seen.add(key)
    rows.push({
      catalog: 'MusicBrainz',
      collectionId: r.id,
      collectionName: r.title,
      artistName: artist,
      releaseDate: r.date,
      trackCount: r['track-count'],
      version: r.disambiguation || r.country,
      collectionViewUrl: 'https://musicbrainz.org/release/' + r.id,
      artworkUrl100: `https://coverartarchive.org/release/${r.id}/front-250`,
    })
  }
  return rows
}
async function queryArchive(term) {
  const params = new URLSearchParams({
    q: `collection:netlabels AND mediatype:audio AND title:${quote(term)}`,
    rows: 40,
    output: 'json',
  })
  for (const field of ['title', 'identifier', 'creator', 'date'])
    params.append('fl[]', field)
  const { response } = await json(ia + 'advancedsearch.php?' + params)
  const rows = []
  for (const doc of response.docs) {
    const id = doc.identifier
    if (!archiveId.test(id) || typeof doc.title !== 'string') continue
    const parts = doc.title.split(/\s+[-–—]\s+/)
    const artist =
      parts.length === 2
        ? parts[0]
        : [doc.creator].flat().filter(Boolean).join(', ')
    if (!artist) continue
    rows.push({
      catalog: 'Internet Archive',
      collectionId: id,
      collectionName: parts.length === 2 ? parts[1] : doc.title,
      artistName: artist,
      releaseDate: doc.date,
      collectionViewUrl: ia + 'details/' + id,
      artworkUrl100: ia + 'services/img/' + id,
    })
  }
  return rows
}
export async function searchCatalog(term, source) {
  const rows = await (source === 'mb' ? queryMB(term) : queryArchive(term))
  const score = (r) =>
    Number(normal(r.collectionName) === normal(term)) * 10 +
    Number(r.trackCount > 2) * 2 +
    Number(Boolean(r.releaseDate)) -
    Number(
      /deluxe|discbox|limited|remaster|expanded|anniversary|bonus|special|reissue/i.test(
        r.version || '',
      ),
    ) *
      2
  return rows.sort((a, b) => score(b) - score(a)).slice(0, 18)
}
function seconds(raw) {
  if (!raw) return undefined
  const n = String(raw)
    .split(':')
    .reduce((v, part) => v * 60 + Number(part), 0)
  return Number.isFinite(n) && n > 0 ? n : undefined
}
export async function catalogDetails(row) {
  const id = row.collectionId
  let remoteCover = row.artworkUrl100,
    tracks = [],
    genre,
    count = row.trackCount
  if (row.catalog === 'MusicBrainz') {
    remoteCover = remoteCover.replace('front-250', 'front-500')
    const release = await json(
      mb + id + '?inc=recordings+genres+release-groups&fmt=json',
    ).catch(() => null)
    if (release) {
      tracks =
        release.media?.flatMap((d) =>
          (d.tracks || []).map((t) => ({
            title: t.title,
            duration: t.length > 0 ? t.length / 1000 : undefined,
          })),
        ) ?? []
      genre = [
        ...(release.genres ?? []),
        ...(release['release-group']?.genres ?? []),
      ].sort((a, b) => b.count - a.count)[0]?.name
    }
  } else {
    const info = await json(ia + 'metadata/' + id).catch(() => null)
    if (info?.files) {
      const images = info.files.filter(
        (f) =>
          f.source === 'original' &&
          /\.(png|jpe?g|webp)$/i.test(f.name) &&
          !f.name.includes('/'),
      )
      const cover =
        images.find(
          (f) =>
            f.name.toLowerCase().startsWith(id.toLowerCase() + '.') ||
            /front|cover/i.test(f.name),
        ) ?? images[0]
      if (cover)
        remoteCover =
          remoteArt(`${ia}download/${id}/${encodeURIComponent(cover.name)}`) ??
          remoteCover
      const files = info.files.filter((f) => f.source === 'original' && f.title)
      for (const ext of ['flac', 'mp3', 'ogg', 'wav']) {
        const group = files.filter((f) =>
          f.name.toLowerCase().endsWith('.' + ext),
        )
        if (group.length) {
          tracks = group.map((f) => ({
            title: f.title,
            duration: seconds(f.length),
          }))
          break
        }
      }
    }
  }
  count = count || tracks.length || undefined
  const duration =
    count && tracks.length === count && tracks.every((t) => t.duration)
      ? Math.round(tracks.reduce((s, t) => s + t.duration, 0))
      : undefined
  return {
    remoteCover,
    override: {
      url: row.collectionViewUrl,
      date: row.releaseDate?.slice(0, 10),
      source: row.catalog,
      sourceId: id,
      tracks,
      genre,
      trackCount: count,
      duration,
    },
  }
}
