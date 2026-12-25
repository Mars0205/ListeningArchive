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
  page.setDefaultTimeout(5000)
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
  await page.route('**/assets/*.js', async (route) => {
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
