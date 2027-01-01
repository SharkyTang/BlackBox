import { chromium } from 'playwright'
import { writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = process.env.URL || 'http://127.0.0.1:4188/'
assert.equal(new URL(base).hostname, '127.0.0.1')
const fixture = JSON.parse(readFileSync('qa/vectors.json')).secure
const b = await chromium.launch()
const done = [],
  errors = []
try {
  const ctx = await b.newContext({
    viewport: { width: 1536, height: 1024 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => errors.push(e.name))
  p.setDefaultTimeout(5000)
  await p.goto(base)
  const choose = async (name) => {
    await p.click('.palette')
    await p.click('[data-skin=' + name + ']')
  }
  const check = async (value) => {
    await p.waitForFunction((v) => document.querySelector('#result')?.value === v, value)
  }
  await choose('xp')
  await p.fill('#source', '晚安')
  await p.click('#copy')
  await p.waitForSelector('[data-action=copy]')
  await p.click('.edits button:last-child')
  await p.click('[data-direction=decode]')
  await p.click('.edits button:first-child')
  await check('晚安')
  done.push('native Clipboard API successful write, flag, clear and read back, public fixture only')
  await p.fill('#source', '0x41')
  await check('A')
  await p.focus('#source')
  await choose('aqua')
  await p.waitForFunction(() => document.activeElement?.id === 'source')
  await check('A')
  done.push('focus, direction and text preserved on palette change')
  await p.fill('#source', '41 '.repeat(5600))
  await check('A'.repeat(5600))
  await p.locator('.right .rail button:last-child').click()
  assert.ok((await p.locator('#result').evaluate((el) => el.scrollTop)) > 0)
  done.push('Worker, long continuous result and scroll control')
  await p.click('[data-tab=secure]')
  await p.fill('#source', fixture.text)
  await p.fill('#password', fixture.passphrase)
  await p.click('#submit')
  await p.waitForFunction(() => document.querySelector('#result').value.startsWith('BB1.'))
  const sealed = await p.inputValue('#result')
  await choose('xp')
  assert.equal(await p.inputValue('#result'), sealed)
  await p.click('#copy')
  await p.waitForSelector('[data-action=copy]')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.click('[data-direction=decode]')
  await p.click('.mini-paste')
  await p.waitForFunction((v) => document.querySelector('#source').value === v, sealed)
  await p.fill('#password', fixture.passphrase)
  await p.click('#submit')
  await check('晚安')
  await p.waitForSelector('.compact .short-code')
  await p.click('#source')
  assert.equal(await p.inputValue('#source'), sealed)
  await p.locator('[aria-label="显示口令"]').click()
  assert.equal(await p.getAttribute('#password', 'type'), 'text')
  await p.click('[aria-label="隐藏口令"]')
  done.push(
    'random packet unchanged on theme switch, complete copy and paste across rotation, mobile preview, eye',
  )
  await p.click('.mobile-clear')
  await check('')
  await p.click('[data-direction=encode]')
  await p.click('.generate')
  assert.equal((await p.inputValue('#password')).length, 24)
  await p.fill('#source', 'A')
  for (const [width, height] of [
    [390, 394],
    [844, 390],
    [768, 512],
    [320, 300],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    await p.click('#submit')
    await p.waitForFunction(() => document.querySelector('#result').value.startsWith('BB1.'))
    const btn = p.locator('#copy')
    await btn.scrollIntoViewIfNeeded()
    assert.ok(
      await btn.evaluate((el) => {
        const r = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      }),
    )
  }
  done.push('virtual keyboard viewport reduction, rotation, half-width equivalent, touch action reachable')
  await p.setViewportSize({ width: 1280, height: 800 })
  const session = await ctx.newCDPSession(p)
  await session.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 })
  assert.equal(await p.evaluate(() => visualViewport.scale), 2)
  await session.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 })
  done.push('Chromium 2x visual viewport magnification, distinct from browser menu zoom')
  await p.click('.gear')
  await p.locator('.panel input[type=checkbox]').check()
  await p.keyboard.press('Escape')
  await p.reload()
  await p.waitForSelector('.bb-mascot[data-still=true]')
  assert.equal(await p.inputValue('#source'), '')
  await p.click('.gear')
  await p.getByRole('button', { name: '恢复默认外观' }).click()
  await p.getByRole('button', { name: '恢复默认外观' }).click()
  await p.locator('.bb-mascot[data-still=false]').waitFor()
  done.push('persistent reduced motion, appearance reset')
  const h = await ctx.newPage()
  await h.addInitScript(() => {
    Object.defineProperty(window, 'isSecureContext', { value: false })
    Object.defineProperty(window, 'onbeforeinstallprompt', { value: null })
    window.addEventListener(
      'beforeinstallprompt',
      (e) => {
        e.preventDefault()
        e.stopImmediatePropagation()
      },
      true,
    )
  })
  await h.goto(base)
  await h.fill('#source', 'A')
  assert.equal(await h.inputValue('#result'), '41')
  await h.click('[data-tab=secure]')
  assert.ok(await h.locator('#submit').isDisabled())
  assert.match(await h.innerText('#feedback'), /HTTPS/)
  await h.click('.gear')
  await h.locator('.panel').getByRole('button', { name: '安装 BLACKBOX' }).click()
  assert.match(await h.innerText('dialog.panel'), /Safari/)
  done.push('simulated missing secure context retains HEX, missing install event opens Safari help')
  assert.deepEqual(errors, [])
  writeFileSync('docs/qa/interaction.json', JSON.stringify({ engine: b.version(), done, errors }, null, 2))
  console.log('Additional UI checks passed', done.length)
} finally {
  await b.close()
}
