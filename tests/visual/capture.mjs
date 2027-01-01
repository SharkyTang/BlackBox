import { chromium } from 'playwright'
import fs from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
import { join } from 'node:path'
const base = process.env.URL || 'http://127.0.0.1:4188/'
const v = JSON.parse(fs.readFileSync('qa/vectors.json')).secure
const root = 'docs/qa/' + (process.argv[2] || 'final')
const dir = process.env.REFERENCE
fs.mkdirSync(root, { recursive: true })
const browser = await chromium.launch()
const coords = {}
try {
  for (const skin of ['xp', 'aqua'])
    for (const mobile of [false, true]) {
      const width = mobile ? 504 : 1536,
        height = mobile ? 970 : 1024
      const page = await browser.newPage({
        viewport: { width, height },
        deviceScaleFactor: 1,
        hasTouch: mobile,
        isMobile: mobile,
        locale: 'zh-CN',
        timezoneId: 'Asia/Shanghai',
      })
      page.setDefaultTimeout(4500)
      page.on('pageerror', (e) => console.log('pageerror', e.message))
      page.on('console', (m) => {
        if (m.type() === 'error') console.log('console', m.text().slice(0, 100))
      })
      await page.clock.setFixedTime(new Date('2026-11-29T02:24:00Z'))
      await page.goto(base)
      await page.locator('[data-open=skin]').click()
      await page.locator('[data-skin=' + skin + ']').click()
      await page.mouse.move(0, 0)
      async function capture(mode) {
        const id = skin + '-' + (mobile ? 'mobile' : 'desktop') + '-' + mode
        const path = join(root, id + '.png')
        await page.waitForTimeout(620)
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.waitForFunction(() => document.querySelector('.bb-mascot')?.dataset.action === 'idle')
        const rects = await page.evaluate(() =>
          Object.fromEntries(
            [
              '.window',
              '.titlebar',
              '.brand',
              '.mascot',
              'h1',
              '.banner',
              '.tabs',
              '.tool',
              '.work',
              '.left .box',
              '.right .box',
              '#copy',
              '.feedback',
              '.status',
              '.pass',
              '#submit',
              '.dock',
              '.taskbar',
            ].map((s) => {
              const r = document.querySelector(s)?.getBoundingClientRect()
              return [s, r && [r.x, r.y, r.right, r.bottom].map(Math.round)]
            }),
          ),
        )
        coords[id] = rects
        const matched = mobile ? mode === 'secure' : mode === 'fun'
        await page.screenshot({ path, fullPage: !matched, caret: 'hide' })
        if (!dir || !matched) return
        const ref = mobile
          ? sharp(join(dir, '03-Mobile.png'))
              .extract({ left: skin === 'xp' ? 123 : 732, top: 83, width: 548, height: 999 })
              .resize(width, height, { fit: 'fill' })
          : sharp(join(dir, skin === 'xp' ? '01-XP.png' : '02-Aqua.png'))
        const original = await ref.removeAlpha().png().toBuffer()
        const side = await sharp({ create: { width: width * 2, height, channels: 3, background: 'white' } })
          .composite([
            { input: original, left: 0, top: 0 },
            { input: path, left: width, top: 0 },
          ])
          .png()
          .toBuffer()
        await sharp(side)
          .png()
          .toFile(join(root, id + '-compare.png'))
        await sharp(side)
          .resize(mobile ? 900 : 1700)
          .png()
          .toFile(join(root, id + '-small.png'))
        const a = await sharp(original).removeAlpha().raw().toBuffer()
        const b = await sharp(path).removeAlpha().raw().toBuffer()
        assert.equal(a.length, b.length)
        const overlay = Buffer.from(a.map((x, i) => Math.round(0.5 * (x + b[i]))))
        await sharp(overlay, { raw: { width, height, channels: 3 } })
          .png()
          .toFile(join(root, id + '-overlay.png'))
        console.log(id, rects['.left .box'], rects['.right .box'], rects['.status'])
      }
      await page.fill('#source', '晚安')
      assert.equal(await page.inputValue('#result'), 'E6 99 9A E5 AE 89')
      await capture('fun')
      await page.click('.swap')
      assert.equal(await page.inputValue('#result'), '晚安')
      if (process.argv[2] === 'final' || !process.argv[2]) {
        await page.click('[data-open=methods]')
        await page.click('[data-mode=caesar]')
        await page.fill('#source', 'Abc XyZ!')
        assert.equal(await page.inputValue('#result'), 'Def AbC!')
        await page.click('.cb-demo summary')
        await capture('classic')
      }
      await page.click('[data-tab=secure]')
      await page.click('[data-direction=decode]')
      await page.fill('#source', v.packet)
      await page.fill('#password', v.passphrase)
      await page.click('#submit')
      await page.waitForFunction(() => document.querySelector('#result').value === '晚安')
      await capture('secure')
      await page.close()
    }
} finally {
  fs.writeFileSync(join(root, 'bounds.json'), JSON.stringify(coords, null, 2))
  await browser.close()
}
