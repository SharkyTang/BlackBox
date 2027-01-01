import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const b = await chromium.launch()
const p = await b.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
try {
  await p.goto(new URL('../../docs/qa/index.html', import.meta.url).href)
  for (const section of ['choices', 'states']) {
    const list = p.locator('#' + section + ' button')
    assert.equal(await list.count(), 3)
    for (const button of await list.all()) {
      await button.click()
      assert.equal(await p.locator('figure').count(), 8)
      await p.evaluate(() => Promise.all(Array.from(document.images, (i) => i.decode())))
      for (const u of await p.locator('a').evaluateAll((links) => links.map((a) => a.href))) {
        if (u.startsWith('file:')) assert.ok(existsSync(fileURLToPath(u)), u)
      }
    }
  }
  await p.locator('video').evaluate(async (v) => {
    v.muted = true
    await v.play()
  })
  await p.waitForFunction(() => document.querySelector('video').currentTime > 0.25, null, { timeout: 3500 })
  assert.deepEqual(errors, [])
  console.log('Gallery, screenshots, local links and video playback passed.')
} finally {
  await b.close()
}
