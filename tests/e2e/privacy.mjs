// Run against the production preview: URL=http://127.0.0.1:4188/ node tests/e2e/privacy.mjs
// Isolated contexts, test-only data, no clipboard access or logging of form values.
import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const base = new URL(process.env.URL || 'http://127.0.0.1:4188/')
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw Error('Loopback preview only')
const sample = JSON.parse(readFileSync(new URL('../../qa/vectors.json', import.meta.url), 'utf8')).secure
const reportDir = new URL('../../docs/qa/', import.meta.url)
const nonce = randomUUID()
const draft = '  e\u0301 🦈\n<img id="bb-unsafe" src="test-invalid"> ' + nonce + '  '
const key = ' BB1-test-' + randomUUID() + ' '
const secrets = [nonce, key.trim(), sample.passphrase, sample.packet]
let stage = 'launch',
  browser
const started = Date.now()
const checks = []
const observations = {
  requests: 0,
  unsafeRequests: 0,
  consoleEvents: 0,
  sensitiveConsoleEvents: 0,
  pageErrors: 0,
  storageAudits: 0,
}
const safe = (condition) => {
  if (!condition) throw Error('check failed')
}
const record = (name) => checks.push(name)
const hasData = (value) => secrets.some((s) => value.includes(s) || value.includes(encodeURIComponent(s)))

// Test harness lives only inside disposable Playwright pages. No native crypto
// result is replaced: only the time when completed promises are delivered changes.
function instrument() {
  if (location.protocol === 'about:') return
  const probe = (window.__privacyProbe = {
    derives: 0,
    hold: false,
    waiting: 0,
    reads: 0,
    writes: 0,
    allowWrite: false,
    flags: 0,
    storageWrites: 0,
    forbiddenWrites: 0,
    hiddenEvents: 0,
  })
  let release,
    written = ''
  probe.matchesCopy = (value) => written === value
  probe.resume = () => {
    probe.hold = false
    release?.()
    release = undefined
  }
  for (const op of ['deriveKey', 'encrypt', 'decrypt']) {
    const original = crypto.subtle[op].bind(crypto.subtle)
    Object.defineProperty(crypto.subtle, op, {
      configurable: true,
      value: async (...args) => {
        if (op === 'deriveKey') probe.derives++
        const result = await original(...args)
        if (op !== 'deriveKey' && probe.hold) {
          probe.waiting++
          await new Promise((resolve) => {
            release = resolve
          })
          probe.waiting--
        }
        return result
      },
    })
  }
  const denied = () => new DOMException('Denied for isolated QA', 'NotAllowedError')
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      async readText() {
        probe.reads++
        throw denied()
      },
      async writeText(value) {
        probe.writes++
        if (!probe.allowWrite) throw denied()
        written = value
      },
    },
  })
  const write = Storage.prototype.setItem
  Storage.prototype.setItem = function (k, v) {
    probe.storageWrites++
    if (
      this !== localStorage ||
      !(
        (k === 'blackbox.theme' && /^(xp|aqua|auto)$/.test(v)) ||
        (k === 'blackbox.reduce' && /^(true|false)$/.test(v))
      )
    )
      probe.forbiddenWrites++
    return write.call(this, k, v)
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) probe.hiddenEvents++
  })
  new MutationObserver((records) => {
    for (const r of records) if (r.target.getAttribute('data-action') === 'copy') probe.flags++
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-action'] })
}

async function createPage(mobile) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1536, height: 1024 },
    isMobile: mobile,
    hasTouch: mobile,
    locale: 'zh-CN',
    serviceWorkers: 'allow',
  })
  context.setDefaultTimeout(12000)
  context.on('request', (request) => {
    observations.requests++
    const url = new URL(request.url())
    if (
      url.origin !== base.origin ||
      !url.pathname.startsWith(base.pathname) ||
      url.search ||
      url.hash ||
      request.method() !== 'GET' ||
      request.postData() ||
      hasData(url.href + JSON.stringify(request.headers()))
    )
      observations.unsafeRequests++
  })
  context.on('console', (message) => {
    observations.consoleEvents++
    if (hasData(message.text())) observations.sensitiveConsoleEvents++
  })
  await context.addInitScript(instrument)
  const page = await context.newPage()
  page.on('pageerror', () => observations.pageErrors++)
  await page.goto(base.href)
  await page.locator('[data-ready="true"]').first().waitFor({ state: 'attached' })
  await skin(page, mobile ? 'aqua' : 'xp')
  await secure(page)
  return page
}

async function audit(page) {
  const state = await page.evaluate(async (markers) => {
    const names = await caches.keys()
    const cachePrefix = 'blackbox:' + encodeURIComponent(new URL('.', location.href).href) + ':'
    let cacheOK = names.length === 1 && names[0].startsWith(cachePrefix)
    const app = new URL('.', location.href).href
    const sensitive = (text) =>
      markers.some((value) => text.includes(value) || text.includes(encodeURIComponent(value)))
    for (const name of names) {
      const cache = await caches.open(name)
      for (const req of await cache.keys()) {
        const path = req.url.slice(app.length)
        if (
          !req.url.startsWith(app) ||
          !/^(index\.html|app\.webmanifest|(?:assets|icons)\/[\w.-]+\.(?:js|css|png|svg|woff))$/.test(path)
        )
          cacheOK = false
        if (/\.(?:js|html|css|webmanifest)$/.test(path)) {
          const body = await (await cache.match(req)).text()
          if (sensitive(body) || body.includes('__privacyProbe')) cacheOK = false
        }
      }
    }
    const allowed = Object.keys(localStorage).every((key) =>
      key === 'blackbox.theme'
        ? /^(auto|xp|aqua)$/.test(localStorage[key])
        : key === 'blackbox.reduce' && /^(true|false)$/.test(localStorage[key]),
    )
    const volatile = [
      window.name,
      location.href,
      JSON.stringify(history.state),
      ...Array.from(
        document.querySelectorAll('[aria-live],[role="status"],[role="alert"]'),
        (el) => el.textContent,
      ),
    ]
    return (
      cacheOK &&
      allowed &&
      !sessionStorage.length &&
      !document.cookie &&
      !(await indexedDB.databases()).length &&
      !window.__privacyProbe.forbiddenWrites &&
      !document.querySelector('#bb-unsafe') &&
      !volatile.some(sensitive)
    )
  }, secrets)
  safe(state && page.url() === base.href)
  observations.storageAudits++
}

const click = (page, selector) =>
  page
    .locator(selector + ':visible')
    .first()
    .click()
const value = (page, selector) => page.locator(selector).inputValue()
const submit = (page) => click(page, '#submit')
const secure = (page) => click(page, '[data-tab="secure"]')
const direction = (page, decode) => click(page, '[data-direction="' + (decode ? 'decode' : 'encode') + '"]')
const empty = async (page) => safe((await value(page, '#result')) === '')
async function skin(page, theme) {
  await click(page, '[data-open="skin"]')
  await click(page, '[data-skin="' + theme + '"]')
  await page.locator('.desktop.' + theme).waitFor({ state: 'attached' })
}
async function edit(page, input, password) {
  await page.fill('#source', input)
  await page.fill('#password', password)
}
async function waitForResult(page, expected) {
  await page.waitForFunction((text) => document.querySelector('#result')?.value === text, expected)
}
async function waitForError(page, fragment) {
  await page.waitForFunction(
    (text) => document.querySelector('#feedback.invalid')?.textContent.includes(text),
    fragment,
  )
  await empty(page)
  safe(await page.locator('#copy').isDisabled())
}
async function encrypt(page, text, password) {
  await direction(page, false)
  await edit(page, text, password)
  await submit(page)
  await page.waitForFunction(() => /^BB1\.[a-zA-Z0-9_-]+$/.test(document.querySelector('#result')?.value))
  const data = await value(page, '#result')
  secrets.push(data)
  return data
}
async function decrypt(page, packet, password, text) {
  await direction(page, true)
  await edit(page, packet, password)
  await submit(page)
  await waitForResult(page, text)
}

async function startHeld(page, decode = false) {
  await direction(page, decode)
  await edit(page, decode ? sample.packet : draft, decode ? sample.passphrase : key)
  const before = await page.evaluate(() => {
    window.__privacyProbe.hold = true
    return window.__privacyProbe.derives
  })
  await submit(page)
  await page.waitForFunction(() => window.__privacyProbe.waiting === 1)
  safe(await page.locator('#submit').isDisabled())
  await page.keyboard.press('Control+Enter')
  await page.keyboard.press('Control+Enter')
  safe((await page.evaluate(() => window.__privacyProbe.derives)) === before + 1)
  await empty(page)
}

async function release(page) {
  await page.evaluate(() => window.__privacyProbe.resume())
  await page.waitForFunction(() => window.__privacyProbe.waiting === 0)
  // Give both the real promise chain and pending React rendering a chance to finish.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
}

async function lifecycle(page) {
  // Exercise actual Chromium freeze/resume when available. Explicit lifecycle
  // events below also cover engines that keep headless pages visible.
  const session = await page.context().newCDPSession(page)
  const prior = await page.evaluate(() => window.__privacyProbe.hiddenEvents)
  try {
    await session.send('Page.setWebLifecycleState', { state: 'frozen' })
  } finally {
    await session.send('Page.setWebLifecycleState', { state: 'active' })
    await session.detach()
  }
  await page.bringToFront()
  const wasHidden = await page.evaluate((n) => window.__privacyProbe.hiddenEvents > n, prior)
  if (!wasHidden) {
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }
  return wasHidden ? 'Chromium freeze + hidden event' : 'synthetic visibilitychange'
}

async function run() {
  stage = 'launch'
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PW_CHROMIUM_EXECUTABLE_PATH || undefined,
  })
  stage = 'T06 desktop and mobile launch'
  const desktop = await createPage(false)
  const mobile = await createPage(true)
  stage = 'T06 desktop to mobile and randomization'
  const first = await encrypt(desktop, draft, key)
  const second = await encrypt(desktop, draft, key)
  safe(first !== second)
  await audit(desktop)
  await decrypt(mobile, first, key, draft)
  await audit(mobile)
  stage = 'T06 mobile to desktop and public vector'
  const reply = await encrypt(mobile, draft, key)
  await decrypt(desktop, reply, key, draft)
  await audit(desktop)
  await decrypt(desktop, sample.packet, sample.passphrase, sample.text)
  await decrypt(mobile, sample.packet, sample.passphrase, sample.text)
  await audit(mobile)
  await mobile.context().close()
  record(
    'T06 XP desktop ↔ Aqua mobile emulation, repeated encryption, public vector, multiline and literal HTML',
  )
  const p = desktop
  await p.bringToFront()

  stage = 'T07 authentication errors and stale plaintext'
  const failure = '口令不正确或消息已损坏'
  const damaged = Buffer.from(sample.packet.slice(4), 'base64url')
  damaged[28] ^= 1
  for (const [packet, password] of [
    [sample.packet, key],
    ['BB1.' + damaged.toString('base64url'), sample.passphrase],
    ['BB1.' + damaged.subarray(0, -1).toString('base64url'), sample.passphrase],
  ]) {
    await edit(p, packet, password)
    await empty(p)
    await submit(p)
    await waitForError(p, failure)
    safe((await p.locator('#feedback [role="status"]').textContent()) === failure)
  }
  stage = 'T07 preflight before key derivation'
  const calls = await p.evaluate(() => window.__privacyProbe.derives)
  for (const [packet, reason] of [
    ['BB2.' + sample.packet.slice(4), '版本'],
    ['BB1.q9Qk2XR7m...', '长度'],
    [sample.packet + '=', '格式'],
    ['BB1.' + 'A'.repeat(87441), '长度'],
  ]) {
    await edit(p, packet, key)
    await submit(p)
    await waitForError(p, reason)
  }
  await direction(p, false)
  for (const [text, password, reason] of [
    ['A'.repeat(65537), key, '65,536'],
    ['a', 'é'.repeat(513), '1,024'],
    ['a', '   ', '空白'],
    ['', key, '原文'],
  ]) {
    await edit(p, text, password)
    await submit(p)
    await waitForError(p, reason)
  }
  safe((await p.evaluate(() => window.__privacyProbe.derives)) === calls)
  record(
    'T07 wrong password, modified and truncated packet, unknown version, bad format, empty/oversized values, no stale output or premature derivation',
  )

  stage = 'T08 clipboard denial'
  await decrypt(p, sample.packet, sample.passphrase, sample.text)
  safe(await p.evaluate(() => window.__privacyProbe.reads === 0 && window.__privacyProbe.writes === 0))
  await p.click('#copy')
  await p.waitForFunction(() => document.querySelector('#feedback')?.textContent.includes('手动复制'))
  safe(
    await p.evaluate(() => {
      const result = document.querySelector('#result')
      return (
        document.activeElement === result &&
        result.selectionStart === 0 &&
        result.selectionEnd === result.value.length &&
        window.__privacyProbe.flags === 0 &&
        window.__privacyProbe.writes === 1
      )
    }),
  )
  await p.locator('.edits button').first().click()
  await p.waitForFunction(() => document.querySelector('#feedback')?.textContent.includes('系统粘贴'))
  safe(await p.evaluate(() => document.activeElement.id === 'source' && window.__privacyProbe.reads === 1))
  stage = 'T08 clipboard payload isolation'
  const complete = await encrypt(p, draft, key)
  await p.evaluate(() => {
    window.__privacyProbe.allowWrite = true
  })
  await p.click('#copy')
  await p.waitForFunction(() => window.__privacyProbe.flags > 0)
  safe(await p.evaluate((expected) => window.__privacyProbe.matchesCopy(expected), complete))
  await audit(p)
  record(
    'T08 isolated Clipboard API denial, manual selection and focus, flag gating and ciphertext-only write',
  )

  for (const action of ['clear', 'input', 'password', 'direction', 'leave', 'close', 'background', 'skin']) {
    stage = 'T08 pending operation / ' + action
    await startHeld(p, action !== 'background' && action !== 'clear')
    if (action === 'clear') await p.locator('.edits button').last().click()
    if (action === 'input') await p.fill('#source', 'changed')
    if (action === 'password') await p.fill('#password', 'changed')
    if (action === 'direction') await direction(p, false)
    if (action === 'leave') {
      await click(p, '[data-tab="fun"]')
      safe((await value(p, '#source')) === '')
      await secure(p)
    }
    if (action === 'close') {
      await click(p, '.win-close')
      await click(p, '.reopen')
    }
    if (action === 'background') {
      const method = await lifecycle(p)
      await p.locator('.locked').waitFor()
      await p.getByRole('button', { name: '恢复草稿' }).click()
      safe((await value(p, '#source')) === draft && (await value(p, '#password')) === '')
      record('T08 draft masked and explicitly restored via ' + method)
    }
    if (action === 'skin') await skin(p, 'aqua')
    await release(p)
    if (action === 'skin') {
      await waitForResult(p, sample.text)
      await skin(p, 'xp')
      safe((await value(p, '#result')) === sample.text)
    } else await empty(p)
    if (['clear', 'direction', 'leave', 'close'].includes(action)) {
      safe((await value(p, '#source')) === '' && (await value(p, '#password')) === '')
    }
  }
  record(
    'T08 real crypto promise delayed, duplicate shortcuts blocked, cancel on clear/edit/password/direction/leave/close/background, skin keeps task',
  )
  stage = 'T08 stale callback arriving after newer success'
  await startHeld(p, true)
  await p.evaluate(() => {
    window.__privacyProbe.hold = false
  })
  await decrypt(p, first, key, draft)
  await release(p)
  safe((await value(p, '#result')) === draft)
  await audit(p)
  record('T08 latest result preserved after previous delayed completion')

  stage = 'T08 visible password and plaintext on hiding'
  await p.getByRole('button', { name: '显示口令' }).click()
  safe((await p.locator('#password').getAttribute('type')) === 'text')
  const background = await lifecycle(p)
  await empty(p)
  safe(
    (await value(p, '#password')) === '' &&
      (await p.locator('#password').getAttribute('type')) === 'password',
  )
  safe((await value(p, '#source')) === first)
  record('T08 plaintext removed, password erased and masked, received ciphertext kept via ' + background)

  stage = 'T08 timeout'
  const t = Date.now()
  await p.clock.setFixedTime(new Date(t))
  await decrypt(p, first, key, draft)
  await p.clock.setFixedTime(new Date(t + 61_000))
  await waitForResult(p, '')
  safe((await value(p, '#password')) === '')
  await direction(p, false)
  await edit(p, draft, key)
  await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })))
  await p.locator('.locked').waitFor()
  await p.clock.setFixedTime(new Date(t + 122_000))
  await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))
  await p.locator('#source').waitFor()
  safe((await value(p, '#source')) === '' && (await value(p, '#password')) === '')
  record(
    'T08 61-second expiry with controlled Date and real interval, persisted pagehide/pageshow events simulated',
  )

  stage = 'T09 generated password and browser history'
  await click(p, '.generate')
  const generated = await value(p, '#password')
  safe(/^[A-Za-z0-9_-]{24}$/.test(generated))
  secrets.push(generated)
  await audit(p)
  await decrypt(p, first, key, draft)
  await audit(p)
  await p.goto('about:blank')
  await p.goBack({ waitUntil: 'commit' })
  await p.locator('#result').waitFor()
  await empty(p)
  if (await p.locator('#password').count()) safe((await value(p, '#password')) === '')
  safe((await value(p, '#source')) !== draft)
  await audit(p)
  record('T09 actual back navigation, generated password, no recovered plaintext or password')
  stage = 'T09 observation checks'
  await desktop.context().close()
  safe(
    observations.requests > 0 &&
      !observations.unsafeRequests &&
      !observations.sensitiveConsoleEvents &&
      !observations.pageErrors,
  )
  record(
    'T09 request method, origin and URL; console; app storage keys, session, cookies, IndexedDB, cache paths and text assets; live regions, history and literal text',
  )
  mkdirSync(reportDir, { recursive: true })
  const report = {
    passed: true,
    when: new Date().toISOString(),
    durationMs: Date.now() - started,
    browser: 'Playwright Chromium ' + browser.version(),
    checks,
    observations,
    limits:
      'Loopback production preview, isolated profiles and mobile emulation. Clipboard substituted in memory. Promise completion and clock timing controlled for races. Real back navigation does not guarantee BFCache. Not an independent security audit.',
  }
  writeFileSync(new URL('privacy.json', reportDir), JSON.stringify(report, null, 2) + '\n')
  console.log('PASS T06–T09, ' + checks.length + ' groups; docs/qa/privacy.json')
}

try {
  await run()
} catch (error) {
  // Never print Playwright argument dumps, which can include field values.
  const line = Array.from(error.stack?.matchAll(/privacy\.mjs:(\d+):\d+/g) ?? [], (m) => m[1])
    .slice(0, 4)
    .join(' → ')
  console.error('FAIL ' + stage + ' (' + error.name + ', privacy.mjs line ' + (line || '?') + ')')
  console.error(JSON.stringify(observations))
  process.exitCode = 1
} finally {
  await browser?.close()
}
