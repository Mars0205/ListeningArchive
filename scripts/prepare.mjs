import { palette } from '../src/palette.js'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
execFileSync(
  process.execPath,
  ['scripts/fetch.mjs', ...process.argv.slice(2)],
  { stdio: 'inherit' },
)
const albums = JSON.parse(readFileSync('src/catalog.json'))
async function theme(album, coverData) {
  let data
  try {
    if (album.cover || coverData)
      data = await sharp(
        coverData
          ? Buffer.from(coverData.split(',')[1], 'base64')
          : 'public/' + album.cover,
      )
        .resize(60, 60, { fit: 'contain', background: '#ffffff' })
        .flatten({ background: '#ffffff' })
        .toColourspace('srgb')
        .raw()
        .toBuffer()
  } catch {
    console.warn('Invalid cover:', album.cover)
    album.cover = null
  }
  return palette(album, data)
}
const config = JSON.parse(readFileSync('content/albums.json'))
for (const album of albums)
  album.theme = await theme(
    album,
    config.albums.find((a) => a.rank === album.rank).coverData,
  )
writeFileSync('src/edition.json', JSON.stringify(albums, null, 2))
