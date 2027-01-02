import { chromium } from 'playwright'
import { readFileSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const base = process.env.URL || 'http://127.0.0.1:4188/'
const round = process.argv[2] || 'final'
const before = round === 'before'
const reference = process.env.REFERENCE
const root = 'docs/qa/visuals/' + round
mkdirSync(root, { recursive: true })
const vector = JSON.parse(readFileSync('qa/vectors.json')).secure
const browser = await chromium.launch()
const bounds = {}
try {
  await Promise.all(
    ['xp', 'aqua'].flatMap((skin, i) =>
      [false, true].map(async (mobile) => {
        const width = mobile ? (i ? 444 : 488) : 1536,
          height = mobile ? (i ? 887 : 805) : 1024
        const page = await browser.newPage({
          viewport: { width, height },
          deviceScaleFactor: 2,
          isMobile: mobile,
          hasTouch: mobile,
          locale: 'zh-CN',
          timezoneId: 'Asia/Shanghai',
        })
        page.setDefaultTimeout(8000)
        await page.clock.setFixedTime(new Date('2027-01-01T02:24:00Z'))
        await page.goto(base)
        await page.click('.palette')
        await page.click('[data-skin=' + skin + ']')
        await page.mouse.move(0, 0)
        if (mobile) {
          await page.click('[data-tab=secure]')
          await page.click('[data-direction=decode]')
          await page.fill('#source', vector.packet)
          await page.fill('#password', vector.passphrase)
          await page.click('#submit')
          await page.waitForFunction(() => document.querySelector('#result').value === '晚安')
        } else {
          await page.fill('#source', '晚安')
          assert.equal(await page.inputValue('#result'), 'E6 99 9A E5 AE 89')
        }
        await page.waitForTimeout(660)
        await page.waitForFunction(() => document.querySelector('.bb-mascot')?.dataset.action === 'idle')
        await page.evaluate(async () => {
          await document.fonts.ready
          scrollTo(0, 0)
        })
        async function shot(n) {
          const id = String(n).padStart(2, '0')
          await page.waitForTimeout(260)
          const rects = await page.evaluate(() =>
            Object.fromEntries(
              [
                '.window',
                '.hero',
                '.tabs',
                '.work',
                '.left .box',
                '.right .box',
                '#copy',
                '.feedback',
                '.status',
                '.author-links',
                '.dock',
                '.about-panel',
                '.start-popup',
                '.xp-shortcuts',
              ].map((s) => {
                const b = document.querySelector(s)?.getBoundingClientRect()
                return [s, b && [b.x, b.y, b.width, b.height].map(Math.round)]
              }),
            ),
          )
          bounds[id] = rects
          const file = root + '/' + id + '.png'
          let clip
          if (n === 7) {
            const [x, y, w, h] = rects['.dock']
            clip = { x: x - 16, y: y - 62, width: w + 32, height: h + 74 }
          }
          await page.screenshot({ path: file, fullPage: n <= 4, caret: 'hide', clip })
          if (!reference || before) return
          const ref = reference + '/' + readdirSync(reference).find((n) => n.startsWith(id + '-'))
          const thumbWidth = mobile ? 420 : 760
          const pair = await Promise.all(
            [ref, file].map(async (f) => {
              const img = sharp(f)
              return img.resize(thumbWidth).png().toBuffer({ resolveWithObject: true })
            }),
          )
          await sharp({
            create: {
              width: 2 * thumbWidth + 8,
              height: Math.max(...pair.map((p) => p.info.height)),
              channels: 3,
              background: '#232831',
            },
          })
            .composite(pair.map((p, i) => ({ input: p.data, left: i * (thumbWidth + 8), top: 0 })))
            .png()
            .toFile(root + '/' + id + '-pair.png')
        }
        await shot((mobile ? 3 : 1) + i)
        if (before) return page.close()
        if (mobile) {
          await page.click('.palette')
          await page.getByRole('button', { name: '关于 BLACKBOX', exact: true }).click()
        } else await page.click('.status .byline')
        await page.waitForSelector('.about-panel')
        await page.mouse.move(0, 0)
        await shot((mobile ? 9 : 5) + i)
        if (!mobile) {
          await page.keyboard.press('Escape')
          if (i) {
            await page.click('.win-min')
            await page.hover('.dock [data-link=repo]')
            await shot(7)
            await page.click('.dock button:first-child')
            await page.click('.dock .dock-item:nth-child(3)')
            await page.click('.about-panel summary')
            await page.waitForSelector('.about-qr')
            await page.screenshot({ path: root + '/qr.png' })
          } else {
            await page.click('.win-min')
            await page.click('.start')
            await page.hover('.start-popup [data-link=repo]')
            await shot(8)
          }
        }
        await page.close()
      }),
    ),
  )
} finally {
  await browser.close()
  writeFileSync(root + '/bounds.json', JSON.stringify(bounds, null, 2))
}
