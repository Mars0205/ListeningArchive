import test from 'node:test'
import assert from 'node:assert/strict'
import { choose, metadata, cacheKey, validate } from './fetch.mjs'

const input = { title: 'Ｃａｆé 夜', artist: 'Mélanie', review: '手记' }
const release = {
  id: 'one',
  title: 'cafe\u0301 夜',
  'artist-credit': [{ name: 'MÉLANIE' }],
  'release-group': { id: 'a', genres: [{ name: 'jazz', count: 4 }] },
  date: '2025-01-01',
  score: 98,
  status: 'Official',
  country: 'US',
  'track-count': 2,
}

test('NFKC, case, region and manual disambiguation', () => {
  const other = { ...release, country: 'JP', id: 'two', date: '2025-02-02' }
  assert.equal(choose(input, [other, release]), release)
  assert.equal(choose({ ...input, country: 'jp' }, [other, release]), other)
  assert.equal(
    choose(input, [release, { ...other, 'release-group': { id: 'b' } }]),
    null,
  )
  assert.equal(choose(input, [release, { ...release, 'track-count': 4 }]), null)
})

test('no silent substitution for bonus, remaster, low score, or different artist', () => {
  for (const change of [
    { title: `${input.title} (Deluxe Edition)` },
    { disambiguation: '2010 remastered' },
    { score: 70 },
    { 'artist-credit': [{ name: 'Someone else' }] },
  ]) {
    assert.equal(choose(input, [{ ...release, ...change }]), null)
  }
})

test('sum milliseconds only for complete track lists; ignore dead links', () => {
  const r = {
    ...release,
    media: [
      { 'track-count': 2, tracks: [{ length: 120400 }, { length: 30400 }] },
    ],
    relations: [
      { ended: true, url: { resource: 'https://open.spotify.com/album/old' } },
      { url: { resource: 'https://music.apple.com/us/album/live' } },
    ],
  }
  const info = metadata(r)
  assert.equal(info.duration, 151)
  assert.equal(info.trackCount, 2)
  assert.equal(info.genre, 'jazz')
  assert.equal(info.url, 'https://music.apple.com/us/album/live')
  r.media[0].tracks[0].length = null
  assert.equal(metadata(r).duration, undefined)
  r.media[0].tracks.shift()
  assert.equal(metadata(r).duration, undefined)
})

test('cache is independent of writing, but not of release selection', () => {
  assert.equal(
    cacheKey(input),
    cacheKey({ ...input, review: '新短评', rank: 3 }),
  )
  assert.notEqual(cacheKey(input), cacheKey({ ...input, country: 'JP' }))
})

test('rank order, duplicate rank and malformed local IDs', () => {
  const config = {
    year: 2025,
    albums: Array.from({ length: 10 }, (_, i) => ({ ...input, rank: 10 - i })),
  }
  assert.equal(validate(config)[0].rank, 1)
  config.albums[0].localId = '../other'
  assert.throws(() => validate(config))
  config.albums[0] = config.albums[1]
  assert.throws(() => validate(config))
})
