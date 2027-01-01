// Run against the production preview, e.g. URL=http://127.0.0.1:4188/ node tests/e2e/classic.mjs
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = new URL(process.env.URL || 'http://127.0.0.1:4188/')
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname), 'Use a local preview.')
const { classic: fixtures } = JSON.parse(
  await readFile(new URL('../../qa/vectors.json', import.meta.url), 'utf8'),
)
const report = new URL('../../docs/qa/classic.json', import.meta.url)

const tests = {
  caesar: 'dial key, pointer drag, minimum and maximum settings, unsupported text warning',
  vigenere: 'cyclic key alignment, invalid and empty key, lower-case key',
  atbash: 'selected letter, clickable mirror pairs, unsupported text warning',
  'rail-fence': 'two and 32 rails, grapheme clusters, short text, boundary collision',
  bacon26: 'case and whitespace normalization, invalid group, out-of-range group',
  enigma:
    'lamp and signal path, double-step, replay, ring BBB, distinct rotors, plugboard validation, reflector C',
}
async function scenario(browser, skin, mobile) {
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1536, height: 1024 }
  const context = await browser.newContext({ viewport, locale: 'zh-CN', isMobile: mobile, hasTouch: mobile })
  const page = await context.newPage()
  page.setDefaultTimeout(5000)
  const $ = (selector) => page.locator(selector)
  const button = (root, name) => root.getByRole('button', { name, exact: true })
  const demo = $('.cb-demo')
  const step = (name) => button(demo, name).click()
  const source = $('#source')
  const output = $('#result')
  const type = (value) => source.fill(value)
  const expectOutput = async (expected) => {
    await page.waitForFunction((value) => document.getElementById('result')?.value === value, expected)
    assert.equal(await $('#copy').isDisabled(), !expected)
    assert.equal(await $('.swap').isDisabled(), !expected)
  }
  const invalid = async (pattern) => {
    await expectOutput('')
    assert.match(await $('#feedback.invalid').innerText(), pattern)
  }
  const left = $('.cb-wheel-select select').first()
  const windows = async (expected) => {
    await page.waitForFunction(
      (w) => Array.from(document.querySelectorAll('.cb-windows strong'), (e) => e.textContent).join('') === w,
      expected,
    )
  }
  const noOverflow = async (phase) => {
    const overflow = await page.evaluate(() => {
      const nodes = [document.documentElement, ...document.querySelectorAll('.cb-zone, .cb-full[open]')]
      return Math.max(...nodes.map((element) => element.scrollWidth - element.clientWidth))
    })
    assert.ok(overflow <= 2, phase + ' exceeds the available width by ' + overflow + ' CSS pixels')
  }
  let uncaught = 0
  page.on('pageerror', () => uncaught++)
  const passed = []
  let mode = 'navigation'

  try {
    await page.goto(origin.href)
    await $('.palette').click()
    await $('[data-skin="' + skin + '"]').click()
    await $('.desktop.' + skin).waitFor()
    // Exercise both alternate entries before testing the grouped picker.
    if (mobile) {
      await $('.palette').click()
      await button($('dialog.panel'), '古典密码').click()
    } else {
      await $('.sysmenu button')
        .filter({ hasText: skin === 'xp' ? /^工具/ : /^显示/ })
        .click()
      await button($('.popup'), '古典密码').click()
    }
    assert.match(await $('#method').innerText(), /凯撒/)
    for (const fixture of fixtures) {
      mode = fixture.mode
      await $('#method').click()
      const jump = button($('.jump'), '古典密码')
      if (await jump.isVisible()) await jump.click()
      await $('[data-mode="' + mode + '"]').click()
      await $('[data-direction=encode]').click()
      const clear = $('.edits button').filter({ hasText: '清空' })
      if (await clear.isVisible()) await clear.click()
      else await type('')
      await button($('#feedback'), '试试示例').click()
      assert.equal(await source.inputValue(), fixture.text)
      await expectOutput(fixture.code)
      await $('.swap').click()
      assert.equal(await source.inputValue(), fixture.code)
      await expectOutput(fixture.text)
      await $('.swap').click()
      await expectOutput(fixture.code)
      await $('.variant').click()
      await button($('dialog.panel'), '打开逐步演示').click()
      await $('.cb-demo[open]').waitFor()
      await step('下一步')
      await $('.cb-event strong').waitFor()
      await step('上一步')
      assert.equal(await button(demo, '上一步').isDisabled(), true)
      await step('全屏')
      await $('.cb-full[open]').waitFor()
      await step('播放')
      await $('.cb-event strong').waitFor()
      await step('暂停')
      await step('复位')
      assert.equal(await button(demo, '上一步').isDisabled(), true)
      await noOverflow('full-screen')
      if (mobile) await step('退出全屏')
      else await page.keyboard.press('Escape')
      await $('.cb-full').waitFor({ state: 'detached' })
      await step('下一步')
      await noOverflow('inline replay')

      if (mode === 'caesar') {
        const dial = $('.cb-dial svg')
        await dial.press('ArrowRight')
        await expectOutput('Efg BcD!')
        await dial.press('Home')
        await expectOutput(fixture.text)
        await dial.press('End')
        await expectOutput('Zab WxY!')
        await dial.scrollIntoViewIfNeeded()
        const { x, y, width, height } = await dial.boundingBox()
        await page.mouse.move(x + width / 2, y + height / 5)
        await page.mouse.down()
        await page.mouse.move(x + width * 0.8, y + height / 2, { steps: 6 })
        await page.mouse.up()
        assert.notEqual(await dial.getAttribute('aria-valuenow'), '25')
        await type('晚安')
        assert.match(await $('#feedback').innerText(), /未转换/)
      } else if (mode === 'vigenere') {
        const row = $('.cb-align tr').nth(1).locator('td')
        assert.equal((await row.allTextContents()).slice(0, 6).join(''), 'LEMONL')
        await $('.cb-key').fill('')
        await invalid(/密钥/)
        await $('.cb-key').fill('L1')
        await invalid(/密钥/)
        await $('.cb-key').fill('lemon')
        await expectOutput(fixture.code)
      } else if (mode === 'atbash') {
        await $('.cb-params select').selectOption('F')
        assert.match(await $('.cb-pair').innerText(), /F ↔ U/)
        await step('B')
        assert.match(await $('.cb-mirror strong').innerText(), /B ↔ Y/)
        await type('晚安')
        assert.match(await $('#feedback').innerText(), /未转换/)
      } else if (mode === 'rail-fence') {
        await $('.cb-params select').selectOption('32')
        await expectOutput(fixture.text)
        assert.match(await $('#feedback').innerText(), /没有变化/)
        await $('.cb-params select').selectOption('2')
        await type('A👩‍👩‍👧‍👦é !')
        await expectOutput('Aé!👩‍👩‍👧‍👦 ')
        await type('🇨x🇳')
        await invalid(/字素边界/)
      } else if (mode === 'bacon26') {
        await type(' a  z ')
        await expectOutput('AAAAA / BBAAB')
        await $('[data-direction=decode]').click()
        await type('BBBBB')
        await invalid(/超出/)
        await type('ABA')
        await invalid(/5 个/)
      } else if (mode === 'enigma') {
        await windows('AAB')
        assert.equal(await $('.cb-lit').innerText(), 'B')
        assert.equal(await $('.cb-path b').count(), 10)
        assert.equal(await $('.cb-path b').last().innerText(), 'B')
        await $('.cb-start').fill('ADU')
        await windows('ADU')
        for (const value of ['ADV', 'AEW', 'BFX']) {
          await step('下一步')
          await windows(value)
        }
        await step('复位')
        await windows('ADU')
        await $('.cb-start').fill('AAA')
        await $('.cb-rings').fill('BBB')
        await expectOutput('EWTYX')
        await left.selectOption('II')
        await invalid(/不同/)
        await left.selectOption('IV')
        await $('.cb-plugboard').fill('AB BC')
        await invalid(/重复/)
        await $('.cb-plugboard').fill('AB CD')
        await $('.cb-params label select').selectOption('C')
        assert.notEqual(await output.inputValue(), '')
        await $('.swap').click()
        await expectOutput(fixture.text)
        await type('晚安')
        await invalid(/英文字母/)
        await button($('#feedback'), '转到 UTF-8 HEX').click()
        await expectOutput('E6 99 9A E5 AE 89')
      }
      assert.equal(uncaught, 0)
      passed.push(mode)
    }
    return { skin, viewport, mobileEmulation: mobile, passed, uncaught }
  } catch (error) {
    throw new Error(skin + ' ' + viewport.width + ' / ' + mode + ' failed', { cause: error })
  } finally {
    await context.close()
  }
}

const browser = await chromium.launch()
try {
  const cases = []
  for (const mobile of [false, true]) {
    cases.push(...(await Promise.all(['xp', 'aqua'].map((skin) => scenario(browser, skin, mobile)))))
  }
  await mkdir(new URL('./', report), { recursive: true })
  const results = {
    generated: new Date().toISOString(),
    browser: 'Chromium ' + browser.version(),
    headless: true,
    method: 'Playwright, ephemeral contexts; no physical devices',
    common: [
      'menu and picker',
      'fixture and reverse swap',
      'step, back, play, pause, reset',
      'inline and full-screen width',
      'error recovery',
    ],
    tests,
    cases,
  }
  await writeFile(report, JSON.stringify(results, null, 2) + '\n')
  console.log('PASS classic UI · ' + cases.length * fixtures.length + ' scenarios · docs/qa/classic.json')
} finally {
  await browser.close()
}
