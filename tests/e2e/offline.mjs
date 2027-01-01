// npm run build && node tests/e2e/offline.mjs
// Serve production files on loopback only. The update is served from memory;
// dist, the real application, and user browser profiles are never changed.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname } from 'node:path'
import { once } from 'node:events'
import { chromium } from 'playwright'

const dist = new URL('../../dist/', import.meta.url)
const vector = JSON.parse(readFileSync(new URL('../../qa/vectors.json', import.meta.url), 'utf8'))
const sw = readFileSync(new URL('sw.js', dist), 'utf8')
const version = sw.match(/const version='([a-f0-9]{16})'/)?.[1]
assert.ok(version, 'Build the production bundle with npm run build first')
const files = JSON.parse(sw.match(/files=(\[.*?\]);/)?.[1] ?? '[]')
assert.ok(files.includes('index.html') && files.includes('app.webmanifest'))
const next = (version[0] === '0' ? '1' : '0') + version.slice(1)
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
}

function localServer(path) {
  const state = { offline: false, update: false }
  const server = createServer((req, res) => {
    // Even if the browser attempts network fallback, it cannot retrieve assets.
    if (state.offline) return res.writeHead(503).end()
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname
    if (!pathname.startsWith(path)) return res.writeHead(404).end()
    const file = pathname.slice(path.length) || 'index.html'
    if (file !== 'sw.js' && !files.includes(file)) return res.writeHead(404).end()
    let content = readFileSync(new URL(file, dist))
    if (state.update) {
      if (file === 'sw.js') content = sw.replace(version, next)
      if (file === 'index.html')
        content = content.toString().replace('<head>', '<head><meta name="test-revision" content="2">')
    }
    res.writeHead(200, {
      'content-type': mime[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    })
    res.end(content)
  })
  return { server, state }
}

async function result(page, expected) {
  await page.waitForFunction((value) => document.querySelector('#result')?.value === value, expected)
}
async function choose(page, id) {
  await page.locator('[data-open="methods"]:visible').first().click()
  await page
    .locator('[data-mode="' + id + '"]:visible')
    .first()
    .click()
}
async function verifyCachedFiles(page, scope, name) {
  const entries = await page.evaluate(async (key) => {
    const cache = await caches.open(key)
    return (await cache.keys()).map((request) => request.url).sort()
  }, name)
  assert.deepEqual(
    entries,
    files.map((file) => new URL(file, scope).href).sort(),
    'cache must match the exact precache whitelist',
  )
}

async function exercise(browser, path) {
  const { server, state } = localServer(path)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  const scope = origin + path
  const prefix = 'blackbox:' + encodeURIComponent(scope) + ':'
  const sibling = 'blackbox:' + encodeURIComponent(origin + '/elsewhere/') + ':sentinel'
  const foreign = 'other-app:sentinel'
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    serviceWorkers: 'allow',
    locale: 'zh-CN',
  })
  context.setDefaultTimeout(15000)
  const failures = []
  context.on('page', (p) => p.on('pageerror', (error) => failures.push(error.name)))
  try {
    const initial = await context.newPage()
    await initial.goto(scope)
    await initial.locator('[data-ready="true"]').first().waitFor({ state: 'attached' })
    await initial.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
    assert.equal(await initial.evaluate(async () => (await navigator.serviceWorker.ready).scope), scope)
    assert.match(await initial.locator('#method').innerText(), /HEX/)
    if (path !== '/') {
      assert.equal(
        await initial.evaluate(async () => !!(await navigator.serviceWorker.getRegistration('/'))),
        false,
      )
    }
    await verifyCachedFiles(initial, scope, prefix + version)
    await initial.evaluate(
      async (names) => {
        for (const name of names) {
          const bucket = await caches.open(name)
          await bucket.put('/sentinel', new Response('kept'))
        }
      },
      [sibling, foreign],
    )

    // No tool besides default HEX has been opened in this fresh context.
    const cdp = await context.newCDPSession(initial)
    await cdp.send('Network.clearBrowserCache')
    await cdp.detach()
    state.offline = true
    await context.setOffline(true)
    await initial.close()
    const page = await context.newPage()
    const response = await page.goto(scope)
    assert.ok(
      response?.ok() && response.fromServiceWorker(),
      'offline navigation must come from service worker',
    )
    assert.equal(await page.evaluate(() => navigator.onLine), false)
    await page.locator('#source').waitFor()
    const otherSkin = await page
      .locator('.desktop')
      .first()
      .evaluate((el) => (el.classList.contains('aqua') ? 'xp' : 'aqua'))
    await page.locator('[data-open="skin"]:visible').first().click()
    await page
      .locator('[data-skin="' + otherSkin + '"]:visible')
      .first()
      .click()
    await page.locator('.desktop.' + otherSkin).waitFor({ state: 'attached' })

    await choose(page, 'mojibake')
    await page.fill('#source', vector.mojibake[0].text)
    await result(page, vector.mojibake[0].code)
    // First use of the conversion worker must also work offline.
    await page.fill('#source', 'A'.repeat(4097))
    await result(page, 'A'.repeat(4097))
    await choose(page, 'enigma')
    const enigma = vector.classic.find((item) => item.mode === 'enigma')
    await page.fill('#source', enigma.text)
    await result(page, enigma.code)
    await page.locator('[data-tab="secure"]:visible').first().click()
    await page.locator('[data-direction="decode"]:visible').first().click()
    await page.fill('#source', vector.secure.packet)
    await page.fill('#password', vector.secure.passphrase)
    await page.click('#submit')
    await result(page, vector.secure.text)

    const checks = await page.evaluate(async (staticFiles) => {
      const manifest = await (await fetch('./app.webmanifest')).json()
      const images = staticFiles.filter((file) => /\.(png|svg)$/.test(file))
      await Promise.all(
        images.map(async (file) => {
          const image = new Image()
          image.src = new URL(file, location.href).href
          await image.decode()
          if (!image.naturalWidth || !image.naturalHeight) throw new Error('empty image')
        }),
      )
      return {
        sizes: manifest.icons.map((icon) => icon.sizes),
        images: images.length,
        display: manifest.display,
        scope: new URL(manifest.scope, location.href).href,
        start: new URL(manifest.start_url, location.href).href,
      }
    }, files)
    assert.equal(checks.scope, scope)
    assert.equal(checks.start, scope)
    assert.equal(checks.display, 'standalone')
    assert.ok(checks.sizes.includes('192x192') && checks.sizes.includes('512x512'))
    assert.ok(checks.images > 0)

    // The test fixture is public. Do not permit it to appear in any cache key.
    await verifyCachedFiles(page, scope, prefix + version)
    assert.equal(page.url(), scope)
    await page.locator('[data-direction="encode"]:visible').first().click()
    const draft = '本地升级演示草稿'
    await page.fill('#source', draft)
    state.offline = false
    await context.setOffline(false)
    await page.waitForFunction(() => navigator.onLine)
    state.update = true
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update()
    })
    await page.waitForFunction(async () => !!(await navigator.serviceWorker.ready).waiting)
    const update = page.locator('[data-update]:visible').first()
    await update.waitFor()
    assert.equal(await page.locator('#source').inputValue(), draft)
    assert.equal(await page.locator('meta[name="test-revision"]').count(), 0)
    await update.click()
    const confirm = page.getByRole('button', { name: '更新并刷新', exact: true })
    await confirm.waitFor()
    await page.keyboard.press('Escape')
    await confirm.waitFor({ state: 'hidden' })
    assert.equal(await page.locator('#source').inputValue(), draft)
    await page.fill('#source', '')
    await update.click()
    await Promise.all([page.waitForEvent('domcontentloaded'), confirm.click()])
    await page.locator('meta[name="test-revision"][content="2"]').waitFor({ state: 'attached' })
    await page.locator('[data-ready="true"]').first().waitFor({ state: 'attached' })
    await verifyCachedFiles(page, scope, prefix + next)
    const keys = await page.evaluate(async () => caches.keys())
    assert.ok(!keys.includes(prefix + version) && keys.includes(prefix + next))
    for (const key of [sibling, foreign]) {
      assert.equal(
        await page.evaluate(async (name) => {
          if (!(await caches.has(name))) return null
          return (await (await caches.open(name)).match('/sentinel'))?.text()
        }, key),
        'kept',
      )
    }
    assert.deepEqual(failures, [])
    console.log(
      JSON.stringify({
        path,
        chromium: browser.version(),
        version,
        assets: files.length,
        images: checks.images,
        coldOffline: true,
        switchedTo: otherSkin,
        firstUse: ['GBK', 'Worker', 'Enigma', 'BB1'],
        update: 'cancel preserved draft; applied on confirmation',
        foreignCaches: 'preserved',
      }),
    )
  } finally {
    await context.close()
    server.closeAllConnections()
    server.close()
  }
}

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PW_CHROMIUM_EXECUTABLE_PATH || undefined,
})
try {
  for (const path of ['/', '/BLACKBOX/']) await exercise(browser, path)
} finally {
  await browser.close()
}
