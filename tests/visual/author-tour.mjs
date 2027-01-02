// Screen recording of the production preview, with no synthetic app state.
import { chromium } from 'playwright'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const url = process.env.URL || 'http://127.0.0.1:4188/'
assert.equal(new URL(url).hostname, '127.0.0.1')
const dir = 'docs/qa/visuals'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch()
let raw
try {
  const size = { width: 1440, height: 960 }
  const ctx = await browser.newContext({
    viewport: size,
    locale: 'zh-CN',
    recordVideo: { dir: dir + '/recording', size },
  })
  const page = await ctx.newPage()
  const video = page.video()
  page.setDefaultTimeout(5000)
  const wait = (ms) => page.waitForTimeout(ms)
  const pick = async (theme) => {
    await page.click('.palette')
    await wait(320)
    await page.click('[data-skin=' + theme + ']')
    await page.mouse.move(0, 0)
    await wait(510)
  }
  await page.goto(url)
  if (!(await page.locator('.desktop.aqua').count())) await pick('aqua')
  await page.locator('#source').pressSequentially('晚安', { delay: 230 })
  await wait(850)
  await page.hover('.author-links [data-link=repo]')
  await wait(720)
  const dock = page.locator('.dock-item')
  for (const index of [0, 1, 2, 3, 4, 5, 2]) {
    await dock.nth(index).hover()
    await wait(index === 4 ? 1150 : 620)
  }
  await dock.nth(2).click()
  await wait(1450)
  await page.click('.about-scan summary')
  await page.waitForSelector('.about-qr')
  await wait(1650)
  await page.click('.about-close')
  await wait(320)
  await dock.last().click()
  await wait(880)
  await page.getByRole('button', { name: '取消', exact: true }).click()
  await wait(340)
  await pick('xp')
  await page.click('.win-min')
  await wait(600)
  await page.click('.xp-shortcuts [data-link=repo]')
  await wait(720)
  await page.click('.start')
  await page.hover('.start-popup [data-link=repo]')
  await wait(1200)
  await page.hover('.start-popup [data-link=douyin]')
  await wait(600)
  await page.click('.start-popup .xp-start-programs button:first-child')
  await wait(720)
  assert.equal(await page.inputValue('#result'), 'E6 99 9A E5 AE 89')
  await page.click('.byline')
  await wait(1500)
  await page.keyboard.press('Escape')
  await page.mouse.move(0, 0)
  await wait(750)
  await ctx.close()
  raw = await video.path()
} finally {
  await browser.close()
}
const encoded = spawnSync(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-y',
    '-i',
    raw,
    '-an',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '16',
    '-movflags',
    '+faststart',
    dir + '/tour.mp4',
  ],
  { stdio: 'inherit' },
)
assert.equal(encoded.status, 0)
