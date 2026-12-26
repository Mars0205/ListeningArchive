import { chromium } from 'playwright'
import { preview } from 'vite'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('screenshots', { recursive: true })
await mkdir('.cache', { recursive: true })
const server = await preview({ base: './', preview: { host: '127.0.0.1' } }),
  browser = await chromium.launch()
const errors = []
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    hasTouch: true,
  })
  page.on('pageerror', (err) => errors.push(err))
  page.setDefaultTimeout(15000)
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('h1')
  await page.evaluate(() => document.fonts.ready)
  const rank = async (i) =>
    page.waitForFunction(
      (n) =>
        document.querySelector('.rank').textContent ===
        String(n).padStart(2, '0'),
      i,
    )
  async function snap(name) {
    await page.waitForTimeout(940)
    await page.screenshot({
      path: `screenshots/${name}.jpg`,
      quality: 93,
      fullPage: true,
    })
  }
  await snap('01')
  await page.mouse.wheel(0, 120)
  await rank(2)
  await snap('02')
  await page.keyboard.press('ArrowRight')
  await rank(3)
  await snap('03')
  await page.mouse.move(600, 300)
  await page.mouse.down()
  await page.mouse.move(445, 300, { steps: 10 })
  await page.waitForTimeout(130)
  await page.mouse.up()
  await rank(4)
  for (let k = 0; k < 7; k++) await page.keyboard.press('ArrowRight')
  await rank(1)
  await page.waitForTimeout(800)
  await page.locator('.thumb').nth(9).click()
  await rank(10)
  await page.click('#index')
  await snap('index')
  await page.locator('.grid button').first().click()
  await rank(1)
  await page.click('#share')
  await page.waitForSelector('.poster-download:enabled')
  await snap('share')
  for (let i = 0; i < 2; i++) {
    await page.locator('.poster-types button').nth(i).click()
    for (const [j, w, h] of [
      [0, 1080, 1350],
      [1, 1080, 1920],
      [2, 1920, 1080],
    ]) {
      await page.selectOption('select', { index: j })
      await page.waitForSelector('.poster-download:enabled')
      const download = page.waitForEvent('download')
      await page.click('.poster-download')
      const d = await download
      const path = `.cache/poster-${i}-${j}.png`
      await d.saveAs(path)
      const img = sharp(path)
      const meta = await img.metadata()
      assert.deepEqual([meta.width, meta.height, meta.format], [w, h, 'png'])
      if (!j)
        await img.jpeg({ quality: 94 }).toFile(`screenshots/poster-${i}.jpg`)
    }
  }
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await snap('mobile')
  const client = await page.context().newCDPSession(page)
  async function swipe(x, y, dx, dy) {
    for (let n = 0; n <= 11; n++)
      await client.send('Input.dispatchTouchEvent', {
        type: n === 0 ? 'touchStart' : n === 11 ? 'touchEnd' : 'touchMove',
        touchPoints:
          n === 11 ? [] : [{ x: x + (dx * n) / 10, y: y + (dy * n) / 10 }],
      })
  }
  await swipe(300, 220, -135, 5)
  await page.waitForTimeout(800)
  assert.notEqual(await page.textContent('.rank'), '01')
  await page.setViewportSize({ width: 360, height: 560 })
  await swipe(185, 412, 1, -215)
  await page.waitForFunction(() => scrollY > 10)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => scrollTo(0, 0))
  await page.click('#index')
  await page.locator('.grid button').nth(5).click()
  await rank(6)
  await page.screenshot({ path: '.cache/long.jpg', fullPage: true })
  // Edit two ranks, then exercise all dependent surfaces and a storage round trip.
  await page.setViewportSize({ width: 1280, height: 760 })
  await page.click('#edit')
  await page.locator('.edit-list button').first().click()
  await snap('editor')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.fill('[name=year]', '2026')
  await page.selectOption('[name=rank]', '2')
  await page.fill('[name=review]', '个人短评')
  await page.click('#save')
  await rank(3)
  assert.equal(await page.textContent('h1'), 'Fishes')
  await page.reload()
  await page.click('#edit')
  await page.locator('.edit-list button').nth(2).click()
  assert.equal(await page.inputValue('[name=review]'), '个人短评')
  const fixtureAlbum = {
    collectionName: '测试专辑',
    artistName: 'Demo',
    collectionId: 23,
    collectionViewUrl: 'https://music.apple.com/us/album/test/23',
    trackCount: 1,
    artworkUrl100:
      'https://is1-ssl.mzstatic.com/image/thumb/test/100x100bb.jpg',
  }
  await page.route('https://itunes.apple.com/**', (r) =>
    r.fulfill({
      json: {
        results: r.request().url().includes('/search?')
          ? [fixtureAlbum]
          : [
              {
                wrapperType: 'track',
                collectionId: 23,
                trackTimeMillis: 120000,
              },
            ],
      },
    }),
  )
  await page.route('https://*.mzstatic.com/**', (r) =>
    r.fulfill({
      path: 'public/artwork/BSOG0026.jpg',
      headers: { 'Access-Control-Allow-Origin': '*' },
    }),
  )
  await page.route('https://toolbox.marketingtools.apple.com/**', (r) =>
    r.abort(),
  )
  await page.fill('#query', '测试专辑')
  await page.press('#query', 'Enter')
  await page.waitForSelector('#choices button')
  const switched = page.waitForRequest((r) => r.url().includes('country=JP'))
  await page.selectOption('#region', 'JP')
  await switched
  const id = '90cf3f7e-a93a-45e0-8391-8863635ae0d5'
  await page.route('https://musicbrainz.org/**', (r) =>
    r.fulfill({
      json: {
        releases: [
          {
            id,
            title: '测试专辑',
            'artist-credit': [{ name: 'Other artist' }],
          },
        ],
      },
    }),
  )
  await page.route('https://coverartarchive.org/**', (r) => r.abort())
  await page.selectOption('#catalog', 'mb')
  await page.waitForSelector('#choices button:has-text("Other artist")')
  assert.equal(await page.inputValue('#query'), '测试专辑')
  await page.selectOption('#catalog', 'apple')
  await page.click('#choices button')
  await page.waitForSelector('#chosen-store img', { state: 'attached' })
  assert.match(await page.textContent('#chosen-meta'), /2 分钟/)
  assert.equal(await page.textContent('#chosen-artist'), 'Demo')
  await page.click('#save')
  await page.waitForSelector('.sleeve img[src^="https://is1-ssl.mzstatic.com"]')
  await page.click('#share')
  await page.waitForSelector('.poster-download:enabled')
  const consent = page.locator('.cover-rights input')
  for (const type of [0, 1]) {
    if (type) await page.locator('.poster-types button').nth(type).click()
    await page.waitForSelector('.poster-download:enabled')
    assert.equal(await consent.isChecked(), false)
    const without = await page
      .locator('canvas')
      .evaluate((c) => c.toDataURL().length)
    await consent.check()
    await page.waitForSelector('.poster-download:enabled')
    assert.equal(await page.textContent('.poster-panel small'), '')
    const withArt = await page
      .locator('canvas')
      .evaluate((c) => c.toDataURL().length)
    assert.ok(withArt > without + 1000)
  }
  await page.keyboard.press('Escape')
  await page.click('#edit')
  await page.setInputFiles('#photo', 'public/artwork/BSOG0026.jpg')
  await page.waitForSelector('#selected-art img[src^="data:"]')
  await page.click('#save')
  await page.waitForSelector('.sleeve img[src^="data:"]')
  await page.click('#share')
  await page.waitForSelector('.poster-download:enabled')
  assert.equal(await page.textContent('.poster-panel small'), '')
  await page.keyboard.press('Escape')
  await page.click('#edit')
  await page.locator('#editor summary').last().click()
  const backup = page.waitForEvent('download')
  await page.click('#export')
  await (await backup).saveAs('.cache/backup.json')
  page.once('dialog', (dialog) => dialog.accept())
  await page.click('#reset')
  await page.click('#save')
  assert.equal(await page.textContent('.year'), '2025')
  await page.click('#edit')
  await page.setInputFiles('#import', {
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  })
  await page.waitForSelector('#editor [role=status]:text("十张")')
  await page.setInputFiles('#import', '.cache/backup.json')
  await page.waitForSelector('#editor [role=status]:text("已导入")')
  await page.click('#save')
  assert.equal(await page.textContent('.year'), '2026')
  await page.click('#index')
  assert.match(
    await page.locator('.grid button').nth(2).textContent(),
    /测试专辑/,
  )
  await page.keyboard.press('Escape')
  await page.evaluate(() => localStorage.clear())
  await page.setViewportSize({ width: 360, height: 560 })
  await page.route('**/assets/archive.js*', async (route) => {
    const response = await route.fetch()
    const fixture = (await response.text())
      .replaceAll(
        'Fishes',
        '長い夜の音楽 · 无人知晓的远方 / An Unusually Long Album Title'.repeat(
          2,
        ),
      )
      .replaceAll('这一年，', '一段长评，逐字检查断行和阅读。'.repeat(32))
      .replaceAll('Indie Pop', '')
    await route.fulfill({ response, body: fixture })
  })
  await page.route('**/artwork/*', (r) => r.abort())
  await page.reload()
  await page.waitForSelector('.sleeve .missing')
  assert.ok((await page.textContent('article p')).length > 450)
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.querySelector('footer').offsetTop >=
          document.querySelector('p').getBoundingClientRect().bottom,
    ),
  )
  await page.screenshot({ path: '.cache/stress.jpg', fullPage: true })
  await page.click('#share')
  await page.waitForSelector('.poster-download:enabled')
  assert.match(await page.textContent('.poster-panel small'), /Missing/)
  assert.deepEqual(errors, [])
  console.log(
    'Gallery, touch, wheel, drag, keys, index, reduced motion, cover fallback & 6 PNG exports passed.',
  )
} finally {
  await browser.close()
  await server.close()
}
