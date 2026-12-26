import { preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const base = '/SelfBuildTools/tools/listening-archive/'
const server = await preview({ base, preview: { host: '127.0.0.1' } })
const browser = await chromium.launch()
try {
  const url = server.resolvedUrls.local[0]
  const current = await readFile('dist/index.html', 'utf8')
  const first = JSON.parse(await readFile('content/albums.json')).albums.find(
    (a) => a.rank === 1,
  )
  for (const version of ['current', 'stale-query', 'BnqazW7T', 'DQKJ_p8-']) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    })
    const failures = []
    page.on('pageerror', (e) => failures.push(e.message))
    page.on('response', (r) => {
      if (r.url().startsWith(url) && r.status() >= 400) failures.push(r.url())
    })
    if (version !== 'current')
      await page.route(url, (r) => {
        const html =
          version === 'stale-query'
            ? current.replaceAll(/\?v=\w+/g, '?v=old')
            : current
                .replace(/archive\.js\?v=\w+/, `index-${version}.js`)
                .replace(/archive\.css\?v=\w+/, 'index-Xr6PPPSR.css')
        return r.fulfill({ body: html, contentType: 'text/html' })
      })
    // The first edge fails. Use a local picture as the secondary CDN fixture.
    let retried = false
    await page.route('https://is1-ssl.mzstatic.com/**', (r) => r.abort())
    await page.route('https://is2-ssl.mzstatic.com/**', (r) => {
      retried = true
      return r.fulfill({ path: 'public/artwork/BSOG0026.jpg' })
    })
    await page.route('https://toolbox.marketingtools.apple.com/**', (r) =>
      r.abort(),
    )
    await page.goto(url)
    await page.waitForSelector('h1', { timeout: 6000 })
    assert.equal(await page.textContent('h1'), first.title)
    assert.equal(
      await page
        .locator('.stage')
        .evaluate((el) => getComputedStyle(el).display),
      'block',
    )
    if (first.storeCover && !first.coverData) {
      await page.waitForFunction(
        () => document.querySelector('.sleeve img')?.naturalWidth > 0,
      )
      assert.ok(retried)
    }
    assert.equal(await page.locator('.thumb').count(), 10)
    assert.deepEqual(failures, [])
    console.log('Direct entry OK:', version, url)
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
