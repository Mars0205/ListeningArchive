import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import sharp from 'sharp'

const root = new URL('../', import.meta.url)
const file = (path) => new URL(path, root)
const read = async (path) => JSON.parse(await readFile(file(path), 'utf8'))
const save = (path, data) =>
  writeFile(file(path), JSON.stringify(data, null, 2) + '\n')
const mbidPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const credit = (r) =>
  (r['artist-credit'] || [])
    .map((c) => (c.name || c.artist.name) + (c.joinphrase || ''))
    .join('')
const norm = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\s]+/gu, ' ')
    .trim()
const escape = (s) => s.replace(/["\\]/g, '\\$&')

// A high search score alone cannot distinguish reissues, unrelated namesakes or bonus CDs.
export function choose(album, releases) {
  const matches = releases.filter((r) => {
    if (!norm(album.title) || !norm(album.artist)) return false
    if (
      r.status !== 'Official' ||
      !r['release-group']?.id ||
      Number(r.score) < 90
    )
      return false
    if (album.country && album.country.toUpperCase() !== r.country) return false
    if (
      norm(r.title) !== norm(album.title) ||
      norm(credit(r)) !== norm(album.artist)
    )
      return false
    const comment = norm(r.disambiguation || '')
    return !/(deluxe|remaster|expanded|anniversary|bonus|reissue|special edition|limited edition|豪華|限定|重制|重製)/u.test(
      comment,
    )
  })
  if (
    !matches.length ||
    new Set(matches.map((r) => r['release-group'].id)).size !== 1
  )
    return null
  // Prefer the earliest documented official edition; digital worldwide breaks ties.
  matches.sort(
    (a, b) =>
      (a.date || '9999').localeCompare(b.date || '9999') ||
      Number(b.country === 'XW') - Number(a.country === 'XW') ||
      Number(b.media?.[0]?.format === 'Digital Media') -
        Number(a.media?.[0]?.format === 'Digital Media') ||
      a.id.localeCompare(b.id),
  )
  const first = matches[0]
  if (
    matches.some(
      (r) => r.date === first.date && r['track-count'] !== first['track-count'],
    )
  )
    return null
  return first
}

let nextRequest = 0
async function request(url, image = false) {
  for (let attempt = 0; ; attempt++) {
    await wait(Math.max(0, nextRequest - Date.now()))
    nextRequest = Date.now() + 1100
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(20000),
        headers: {
          'User-Agent':
            process.env.MB_USER_AGENT ||
            'ListeningArchive/1.0 (https://github.com/Mars0205/SelfBuildTools)',
        },
      })
      if (!response.ok) {
        const after = response.headers.get('retry-after')
        if (after)
          nextRequest = Math.max(
            nextRequest,
            Number(after) * 1000 + Date.now() || Date.parse(after) || 0,
          )
        await response.body?.cancel()
        throw Object.assign(new Error(`${response.status} ${url}`), {
          permanent:
            response.status < 500 && ![408, 429].includes(response.status),
        })
      }
      return image
        ? Buffer.from(await response.arrayBuffer())
        : await response.json()
    } catch (error) {
      if (error.permanent || attempt === 2) throw error
      await wait(1500 * 2 ** attempt)
    }
  }
}

const mb = (id, options) =>
  request(
    `https://musicbrainz.org/ws/2/release/${id}?` +
      new URLSearchParams({ ...options, fmt: 'json' }),
  )

async function search(album) {
  const title = `release:"${escape(album.title)}"`
  const country = album.country
    ? ` AND country:${album.country.toUpperCase()}`
    : ''
  const result = await mb('', {
    query: `${title} AND artist:"${escape(album.artist)}"${country}`,
    limit: 100,
  })
  const match = choose(album, result.releases)
  if (match) return match.id
  const candidates = result.releases.length
    ? result.releases
    : (await mb('', { query: title + country, limit: 10 })).releases
  console.warn(
    `${album.artist} / ${album.title}: 未找到唯一可信版本，请核对并填入 release mbid`,
  )
  console.table(
    candidates.slice(0, 12).map((r) => ({
      artist: credit(r),
      title: r.title,
      edition: r.disambiguation,
      country: r.country,
      date: r.date,
      tracks: r['track-count'],
      mbid: r.id,
    })),
  )
}

export function metadata(r) {
  const group = r['release-group']
  const tracks = (r.media || []).flatMap((disc) =>
    (disc.tracks || []).map((track) => ({
      disc: disc.position,
      number: track.number,
      title: track.title,
      mbid: track.recording?.id,
      duration: track.length > 0 ? track.length / 1000 : undefined,
    })),
  )
  const count = r.media?.reduce((total, disc) => total + disc['track-count'], 0)
  const complete =
    tracks.length && count === tracks.length && tracks.every((t) => t.duration)
  const genre = [...(r.genres || []), ...(group?.genres || [])]
    .filter((g) => g.count > 0)
    .sort((a, b) => b.count - a.count)[0]?.name
  const urls = (r.relations || [])
    .filter((rel) => !rel.ended)
    .map((rel) => rel.url?.resource)
    .filter((url) =>
      /^https:\/\/(?:music\.apple\.com|open\.spotify\.com|music\.youtube\.com|[\w-]+\.bandcamp\.com|www\.deezer\.com|tidal\.com)\//i.test(
        url,
      ),
    )
  const sourceUrl = `https://musicbrainz.org/release/${r.id}`
  return {
    officialTitle: r.title,
    officialArtist: credit(r),
    date: r.date,
    country: r.country,
    trackCount: count || tracks.length || undefined,
    tracks,
    genre,
    duration: complete
      ? Math.round(tracks.reduce((sum, track) => sum + track.duration, 0))
      : undefined,
    source: 'MusicBrainz',
    sourceUrl,
    mbid: r.id,
    groupId: group?.id,
    urls,
    url: urls[0] || sourceUrl,
    genreCredit: genre
      ? 'MusicBrainz contributors · top genre · https://creativecommons.org/licenses/by-nc-sa/3.0/'
      : undefined,
    coverSource: r['cover-art-archive']?.front
      ? `https://coverartarchive.org/release/${r.id}/front-1200`
      : undefined,
  }
}

export function cacheKey({ title, artist, country, mbid }) {
  return createHash('sha256')
    .update(JSON.stringify([title, artist, country, mbid]))
    .digest('hex')
    .slice(0, 24)
}

async function resolve(album, refresh) {
  if (album.localId) return read(`public/metadata/${album.localId}.json`)
  const cache = `public/metadata/mb-${cacheKey(album)}.json`
  let data = await read(cache).catch((error) => {
    if (error.code !== 'ENOENT') console.warn(`缓存不可用: ${error.message}`)
  })
  if (!data || refresh) {
    try {
      const id = album.mbid || (await search(album))
      if (id) {
        if (!mbidPattern.test(id))
          throw new Error('Invalid MusicBrainz release ID')
        const release = await mb(id, {
          inc: 'artist-credits recordings release-groups genres url-rels',
        })
        if (release.id !== id)
          throw new Error(`发行版已合并，请确认新 mbid: ${release.id}`)
        data = metadata(release)
        await save(cache, data)
      }
    } catch (error) {
      console.warn(
        `${album.title}: ${error.message}；${data ? '沿用已有缓存' : '仅展示手动数据'}`,
      )
    }
  }
  if (
    !data?.coverSource ||
    album.coverAllowed !== true ||
    Object.hasOwn(album.override || {}, 'cover')
  )
    return data
  const cover = `artwork/mb-${data.mbid}.webp`
  const target = file(`public/${cover}`)
  const existing = await readFile(target)
    .then((buffer) => sharp(buffer).metadata())
    .catch(() => null)
  if (!existing || refresh) {
    try {
      const image = await request(data.coverSource, true)
      const result = await sharp(image)
        .rotate()
        .resize({
          width: 1200,
          height: 1200,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 93 })
        .toBuffer()
      await writeFile(target, result)
    } catch (error) {
      console.warn(`${album.title} 封面不可用: ${error.message}`)
      if (!existing) return data
    }
  }
  return { ...data, cover }
}

export function validate({ year, albums }) {
  if (!/^\d{4}$/.test(year) || !Array.isArray(albums) || albums.length !== 10)
    throw new Error('需要四位年份与 10 张专辑')
  const sorted = [...albums].sort((a, b) => a.rank - b.rank)
  sorted.forEach((album, index) => {
    const { rank, title, artist, review, localId, country, mbid, picks } = album
    if (
      rank !== index + 1 ||
      ![title, artist].every((s) => typeof s === 'string' && s.trim()) ||
      typeof review !== 'string' ||
      (picks != null &&
        (!Array.isArray(picks) ||
          !picks.every((s) => typeof s === 'string'))) ||
      (localId && !/^[\w-]+$/.test(localId)) ||
      (country && !/^[a-z]{2}$/i.test(country)) ||
      (mbid && !mbidPattern.test(mbid))
    ) {
      throw new Error(
        `第 ${index + 1} 项配置错误，请检查排名、名称、评价、推荐曲目、localId、country 或 mbid`,
      )
    }
  })
  return sorted
}

export async function buildCatalog(refresh = false) {
  const albums = validate(await read('content/albums.json'))
  for (const dir of ['src', 'public/metadata', 'public/artwork'])
    await mkdir(file(dir), { recursive: true })
  const catalog = []
  for (const album of albums) {
    const { rank, title, artist, review, picks, theme, override } = album
    const item = {
      ...(album.storeCover || album.remoteCover
        ? {}
        : await resolve(album, refresh)),
      ...override,
      rank,
      title,
      artist,
      review,
      picks,
      theme,
    }
    if (item.url && !/^https?:\/\//i.test(item.url))
      throw new Error(`${title}: url 必须为 HTTP(S) 地址`)
    if (
      item.cover &&
      (!item.cover.startsWith('artwork/') || /\.\.|[\\?#%]/.test(item.cover))
    )
      throw new Error(`${title}: cover 必须位于 public/artwork 下`)
    catalog.push(item)
  }
  await save('src/catalog.json', catalog)
  console.log(
    `Listening Archive · ${catalog.length} albums · ${catalog.filter((i) => i.cover).length} covers`,
  )
}

if (import.meta.main)
  await buildCatalog(
    process.argv.includes('--refresh') || process.env.MB_REFRESH === '1',
  )
