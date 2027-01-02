import { chromium, firefox, webkit } from 'playwright'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = process.env.URL || 'http://127.0.0.1:4188/'
const v = JSON.parse(readFileSync('qa/vectors.json'))
assert.ok(['localhost', '127.0.0.1'].includes(new URL(base).hostname))
const viewports = [
  [320, 568],
  [360, 800],
  [390, 844],
  [430, 932],
  [504, 970],
  [768, 1024],
  [1366, 768],
  [1536, 1024],
  [1920, 1080],
  [844, 390],
  [700, 860],
  [1024, 768],
  [640, 360],
]
const results = [],
  fail = []
mkdirSync('docs/qa/viewports', { recursive: true })
function need(val, msg) {
  assert.ok(val, msg)
}
async function run(engine, tool) {
  const browser = await tool.launch()
  const ctx = await browser.newContext({
    locale: 'zh-CN',
    viewport: { width: 1536, height: 1024 },
    reducedMotion: 'reduce',
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(5000)
  const $ = (s) => page.locator(s)
  const click = (s) => $(s).click()
  const fill = (s) => $('#source').fill(s)
  const output = async (t) =>
    await page.waitForFunction((expected) => document.querySelector('#result')?.value === expected, t)
  const mode = async (id) => {
    await click('#method')
    await click('[data-mode=' + id + ']')
  }
  const skin = async (name) => {
    await click('[data-open=skin]')
    await click('[data-skin=' + name + ']')
    await $('.desktop.' + name).waitFor()
  }
  const errors = []
  page.on('pageerror', (e) => errors.push(e.name))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 64))
  })
  let stage = 'launch'
  const item = { engine, version: browser.version(), viewports: [], checks: [] }
  results.push(item)
  try {
    await page.goto(base)
    await $('#source').waitFor()
    for (const s of ['xp', 'aqua']) {
      stage = s + ' window'
      await skin(s)
      await fill('晚安')
      await output(v.utf8[0].hex)
      await click('.palette')
      await click('[data-skin=' + (s === 'xp' ? 'aqua' : 'xp') + ']')
      await output(v.utf8[0].hex)
      await skin(s)
      await page.reload()
      await $('.desktop.' + s).waitFor()
      assert.equal(await $('#source').inputValue(), '')
      await fill('晚安')
      const rect = await $('.titlebar').boundingBox()
      await page.mouse.move(rect.x + 400, rect.y + 16)
      await page.mouse.down()
      await page.mouse.move(rect.x + 420, rect.y + 46, { steps: 4 })
      await page.mouse.up()
      need((await $('.titlebar').boundingBox()).x > rect.x, 'window not moved')
      await click('.win-max')
      await $('.desktop.max').waitFor()
      await click('.win-max')
      await click('.win-min')
      await click('.reopen')
      await output(v.utf8[0].hex)
      await click('.win-close')
      await page.keyboard.press('Escape')
      await output(v.utf8[0].hex)
      await click('.win-close')
      await click('.panel section button')
      await click('.reopen')
      await output('')
      await click('.gear')
      await page.keyboard.press('Escape')
      await click('.sysmenu>div:last-child>button')
      await click('.popup button:first-child')
      await page.keyboard.press('Escape')
      if (s === 'xp') {
        await click('.start')
        await click('.start-popup .xp-start-programs > button:first-child')
      } else await click('.dock button:first-child')
      item.checks.push(stage)
    }
    stage = 'keyboards'
    await $('#source').focus()
    await $('#source').evaluate((el) =>
      el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })),
    )
    await $('#source').evaluate((el) => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, '晚')
      el.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          inputType: 'insertCompositionText',
          data: '晚',
          isComposing: true,
        }),
      )
    })
    await page.waitForTimeout(120)
    assert.equal(await $('#source').inputValue(), '晚')
    await output('')
    await $('#source').evaluate((el) =>
      el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '晚' })),
    )
    stage = 'composition end'
    await output('E6 99 9A')
    stage = 'reduced motion'
    await page.waitForFunction(() => document.querySelector('.bb-mascot').dataset.still === 'true')
    await $('#method').focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Escape')
    stage = 'return focus'
    await page.waitForFunction(() => document.activeElement?.id === 'method')
    await $('[data-tab=fun]').focus()
    await page.keyboard.press('ArrowRight')
    await $('#password').waitFor()
    await page.keyboard.press('ArrowLeft')
    await $('#method').waitFor()
    item.checks.push('IME events, keyboard, reduced motion')
    for (const id of [
      'hex',
      'binary',
      'octal',
      'decimal',
      'base64',
      'unicode',
      'emoji',
      'morse',
      'mojibake',
    ]) {
      stage = id
      await mode(id)
      const row = id === 'morse' ? v.morse[0] : id === 'mojibake' ? v.mojibake[0] : v.utf8[2]
      await fill(row.text)
      await output(row[id] || row.code)
      await click('.swap')
      await output(row.text)
      if (id === 'emoji') {
        await fill('EM1.😀🐈')
        await output('')
        need(await $('#copy').isDisabled(), 'copy remains enabled')
      }
      await click('[data-direction=encode]')
      if (id === 'morse') {
        await fill('晚安')
        await output('')
        await click('#feedback button:last-child')
        await page.waitForFunction(() => document.querySelector('#result').value.startsWith('M1.'))
        await skin('xp')
        await click('.swap')
        await output('晚安')
        await click('[data-direction=encode]')
      }
      if (id === 'mojibake') {
        await fill('中')
        await output('')
        await $('#feedback.invalid').waitFor()
        await click('.variant')
        await click('.panel section button:last-child')
        await fill('€')
        await click('.swap')
        await output('€')
        await click('[data-direction=encode]')
      }
      item.checks.push(id)
    }
    for (const [w, h] of engine === 'chromium'
      ? viewports
      : [
          [390, 844],
          [768, 1024],
          [1366, 768],
        ]) {
      await page.setViewportSize({ width: w, height: h })
      for (const s of ['xp', 'aqua']) {
        stage = s + ' ' + w + 'x' + h
        const inspect = async (mode) => {
          const bad = await page.evaluate(() => {
            const errors = []
            const w = innerWidth
            if (document.documentElement.scrollWidth > w + 1) errors.push('viewport')
            for (const el of document.querySelectorAll(
              'main button:not(.rail button),.pane,.pass,.window,.status,.tool,input,textarea,.cb-params,.brand h1,.feedback',
            )) {
              const r = el.getBoundingClientRect()
              if (!r.width || !r.height) continue
              if (r.left < -1 || r.right > w + 1)
                errors.push(el.className + ' outside ' + r.left + '..' + r.right)
              if (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 3)
                errors.push(el.className + ' text ' + (el.scrollWidth - el.clientWidth))
            }
            return errors
          })
          if (bad.length) {
            fail.push({ engine, stage, mode, bad })
            console.log(engine, stage, mode, bad)
          }
        }
        await skin(s)
        await click('[data-tab=fun]')
        await mode('hex')
        await fill('A🦈中')
        await output(v.utf8[2].hex)
        need((await $('.status').innerText()).includes('3 个字符'), 'grapheme count')
        need((await $('.status').innerText()).includes('8 字节'), 'byte count')
        await inspect('fun')
        await mode('enigma')
        await fill('AAAAA')
        await output('BDZGO')
        await inspect('classic')
        await click('[data-tab=secure]')
        await click('[data-direction=decode]')
        await fill(v.secure.packet)
        await $('#password').fill(v.secure.passphrase)
        await $('#password').press('Control+Enter')
        await output('晚安')
        await inspect('secure')
        if (engine === 'chromium') {
          await page.evaluate(() => window.scrollTo(0, 0))
          await page.screenshot({
            path: 'docs/qa/viewports/' + s + '-' + w + 'x' + h + '.png',
            fullPage: true,
          })
        }
        item.viewports.push(stage)
      }
    }
    assert.deepEqual(errors, [])
    item.passed = !fail.some((f) => f.engine === engine)
    console.log(engine, browser.version(), item.viewports.length, 'skin-viewports')
  } catch (e) {
    console.error(engine, stage, e.message.slice(0, 360), errors)
    fail.push({ engine, stage, error: e.message.slice(0, 360), errors })
  } finally {
    await browser.close()
  }
}
await Promise.all(
  Object.entries({ chromium, webkit, firefox }).map(async ([engine, tool]) => {
    try {
      await run(engine, tool)
    } catch (e) {
      console.log(engine, e.message.slice(0, 240))
      fail.push({ engine, start: e.message.slice(0, 150) })
    }
  }),
)
writeFileSync('docs/qa/matrix.json', JSON.stringify({ results, fail }, null, 2))
assert.equal(fail.length, 0)
