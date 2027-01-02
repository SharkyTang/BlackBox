import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const base = process.env.URL || 'http://127.0.0.1:4188/'
assert.equal(new URL(base).hostname, '127.0.0.1')
const browser = await chromium.launch()
const root = 'docs/qa/visuals/layout'
mkdirSync(root, { recursive: true })
const report = []
const sizes = [
  [320, 568],
  [360, 740],
  [390, 844],
  [430, 932],
  [640, 360],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1366, 768],
  [1536, 1024],
]
try {
  for (const [width, height] of sizes) {
    const mobile = width < 700
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width <= 1024,
      isMobile: width <= 1024,
      locale: 'zh-CN',
    })
    page.setDefaultTimeout(4500)
    const cdp = await page.context().newCDPSession(page)
    if (width === 390)
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 44, bottom: 34 } })
    await page.goto(base)
    for (const skin of ['xp', 'aqua']) {
      const id = skin + '-' + width + 'x' + height
      await page.click('.palette')
      await page.click('[data-skin=' + skin + ']')
      await page.fill('#source', '中'.repeat(12345))
      await page.waitForFunction(() => document.querySelector('.status').textContent.includes('37035'))
      await page.locator('.status').scrollIntoViewIfNeeded()
      const status = await page.evaluate(() => {
        const bar = document.querySelector('.status')
        const rect = bar.getBoundingClientRect()
        const buttons = Array.from(bar.querySelectorAll('a'))
        const links = buttons.map((btn) => {
          const r = btn.getBoundingClientRect()
          return {
            width: r.width,
            height: r.height,
            hit: btn.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
          }
        })
        return {
          links,
          overflow:
            bar.scrollWidth > bar.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1,
          safe: getComputedStyle(document.querySelector('main')).paddingBottom,
          height: Math.round(rect.height),
          text: bar.innerText,
        }
      })
      assert.ok(!status.overflow && status.links.length === 2, id + ' status overflow')
      assert.ok(
        status.links.every((l) => l.hit && (!mobile || (l.width >= 44 && l.height >= 44))),
        id + ' status hit',
      )
      assert.ok(/12345\s*个汉字/.test(status.text) && /37035\s*字节/.test(status.text))
      if (width === 390) assert.equal(status.safe, '34px')
      if (width === 320 || width === 390) await page.screenshot({ path: root + '/' + id + '-status.png' })
      if (mobile) await page.click('.palette')
      else await page.click('.sysmenu > div:last-child > button')
      await page.locator('[data-about]:visible').click()
      await page.locator('.about-panel summary').click()
      await page.waitForSelector('.about-qr')
      const bounds = await page.locator('.about-panel').evaluate((el) => {
        const r = el.getBoundingClientRect(),
          body = el.querySelector('section')
        return {
          x: r.x,
          y: r.y,
          width: r.width,
          height: r.height,
          scrollable: body.scrollHeight > body.clientHeight,
          overflow:
            body.scrollWidth > body.clientWidth + 2 ||
            r.right > innerWidth - 11 ||
            r.bottom > innerHeight - 1 ||
            r.top < 0,
        }
      })
      assert.ok(!bounds.overflow, id + JSON.stringify(bounds))
      await page.locator('.about-close').scrollIntoViewIfNeeded()
      await page.click('.about-close')
      if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape')
      if (skin === 'xp' && !mobile) {
        await page.click('.win-min')
        await page.click('.start')
        const items = page.locator('.start-popup .xp-entry')
        assert.equal(await items.count(), 7)
        await items.last().scrollIntoViewIfNeeded()
        await items.last().click()
        await page.waitForSelector('[aria-label="使用帮助"][open]')
        await page.keyboard.press('Escape')
        await page.click('.task')
      }
      report.push({ id, status, bounds })
      await page.fill('#source', '')
    }
    await page.close()
  }
  console.log('Passed', report.length, 'layout checks')
} finally {
  await browser.close()
  writeFileSync(root + '/report.json', JSON.stringify(report, null, 2))
}
