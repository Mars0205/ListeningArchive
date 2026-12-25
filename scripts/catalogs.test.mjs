import test from 'node:test'
import assert from 'node:assert/strict'
import { remoteArt, searchCatalog, catalogDetails } from '../src/catalogs.js'

test('Internet Archive parses an edition and sums only one encoding of each track', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url)
    if (url.startsWith('https://archive.org/advancedsearch.php?'))
      return Response.json({
        response: {
          docs: [
            {
              identifier: 'album-123',
              title: 'Artist — Example',
              date: '2001-12-01T00:00:00Z',
            },
          ],
        },
      })
    assert.equal(url, 'https://archive.org/metadata/album-123')
    return Response.json({
      files: [
        { name: 'Front Cover.jpg', source: 'original' },
        {
          name: 'song.flac',
          source: 'original',
          title: 'One',
          length: '03:20',
        },
        { name: 'song.mp3', source: 'original', title: 'One', length: '200' },
      ],
    })
  })
  const [row] = await searchCatalog('Example', 'archive')
  assert.equal(row.artistName, 'Artist')
  const result = await catalogDetails(row)
  assert.equal(
    result.remoteCover,
    'https://archive.org/download/album-123/Front%20Cover.jpg',
  )
  assert.equal(result.override.duration, 200)
  assert.equal(result.override.trackCount, 1)
  assert.equal(calls.length, 2)
})

test('remote art is limited to the expected image routes', () => {
  for (const url of [
    'https://archive.org.evil.test/services/img/abc',
    'https://archive.org/download/abc/audio.mp3',
    'https://archive.org/metadata/foo',
    'https://coverartarchive.org/release/abc/front-500',
  ])
    assert.equal(remoteArt(url), undefined)
})
