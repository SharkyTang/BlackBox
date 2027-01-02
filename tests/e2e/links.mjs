// URL=http://127.0.0.1:4188/ node tests/e2e/links.mjs
// Production preview only. No external request is continued; popup responses and
// clipboard permission outcomes are isolated in a disposable Chromium profile.
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import jsQR from 'jsqr'
import sharp from 'sharp'

const base = new URL(process.env.URL || 'http://127.0.0.1:4188/')
if (
  !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) ||
  !['http:', 'https:'].includes(base.protocol) ||
  base.username ||
  base.password ||
  base.search ||
  base.hash ||
  !base.pathname.endsWith('/')
) {
  throw Error('Use a loopback preview URL ending in /')
}
// Independent expectations from the supplied brief, not imported from the app.
const urls = {
  repo: 'https://github.com/SharkyTang/BlackBox',
  douyin: 'https://www.douyin.com/user/MS4wLjABAAAAz7MazCRkwNHJjazQ1ZY_JJ4BGJ2i66A0thya-NtlHUY',
  issues: 'https://github.com/SharkyTang/BlackBox/issues',
}
const version = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url))).version
const report = {
  checks: [],
  intercepted: { repo: 0, douyin: 0, issues: 0 },
  qr: [],
  copies: [],
  localAssets: 0,
  unexpectedRequests: 0,
  scriptErrors: 0,
  environment:
    'Playwright Chromium, isolated clipboard, intercepted HTTPS navigations, SW blocked, Cache Storage sentinel',
}
let stage = 'setup',
  browser
const check = (condition, label) => {
  if (!condition) throw new Error(label)
}
const record = (title) => report.checks.push(title)
const frames = (page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
const button = (root, name) => root.getByRole('button', { name, exact: true })
const link = (root, id) => root.locator('[data-link="' + id + '"]:visible').first()
const active = (locator) => locator.evaluate((el) => el === document.activeElement)
const dialog = (page) => page.locator('dialog.panel[open]')
const dock = (page, n) => page.locator('.dock .dock-item').nth(n - 1)
const status = (page) => page.locator('.status')
const about = (page) => page.locator('.about-panel:visible')
const output = (page, text) =>
  page.waitForFunction((value) => document.querySelector('#result')?.value === value, text)
const hidden = (locator) => locator.waitFor({ state: 'hidden' })
const cleared = (page) =>
  page.evaluate(() => ['source', 'result', 'password'].every((id) => !document.getElementById(id)?.value))
async function closeAll(page) {
  for (let i = 0; i < 4 && (await dialog(page).count()); i++) {
    await page.keyboard.press('Escape')
    await frames(page)
  }
  await hidden(dialog(page))
}
async function choose(page, skin) {
  await page.click('.palette')
  await page.click('[data-skin="' + skin + '"]')
  await page.locator('.desktop.' + skin).waitFor()
  await frames(page)
}

function clipboardHarness() {
  const state = (window.__linkClipboard = { deny: false, writes: 0, reads: 0, value: null })
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      async writeText(text) {
        state.writes++
        if (state.deny) throw new DOMException('Test permission denied', 'NotAllowedError')
        state.value = text
      },
      async readText() {
        state.reads++
        throw new DOMException('Unexpected read', 'NotAllowedError')
      },
    },
  })
}

async function fixture(mobile = false) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1536, height: 1024 },
    locale: 'zh-CN',
    hasTouch: mobile,
    isMobile: mobile,
    serviceWorkers: 'block',
    reducedMotion: 'no-preference',
  })
  context.setDefaultTimeout(6000)
  await context.addInitScript(clipboardHarness)
  const tabs = []
  let armed = null
  // Route at browser-context level, before the first page, to include the
  // initial request of every new tab. DNS is also restricted at launch.
  await context.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const plain =
      req.method() === 'GET' && !req.postData() && !url.search && !url.hash && !url.username && !url.password
    const path = url.pathname.slice(base.pathname.length)
    if (
      url.origin === base.origin &&
      url.pathname.startsWith(base.pathname) &&
      plain &&
      !['xhr', 'fetch', 'eventsource', 'websocket', 'ping'].includes(req.resourceType()) &&
      /^(?:|index\.html|app\.webmanifest|(?:assets|icons)\/[\w.-]+\.(?:png|svg|ico|css|woff2?|js|webp))$/.test(
        path,
      )
    ) {
      report.localAssets++
      return route.continue()
    }
    if (
      armed &&
      plain &&
      url.href === urls[armed] &&
      req.resourceType() === 'document' &&
      req.isNavigationRequest() &&
      !req.headers().referer &&
      !req.headers().cookie
    ) {
      report.intercepted[armed]++
      return route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'"><link rel="icon" href="data:,"><title>Local interception</title>',
      })
    }
    report.unexpectedRequests++
    return route.abort('blockedbyclient')
  })
  await context.routeWebSocket('**/*', (socket) => {
    report.unexpectedRequests++
    socket.close()
  })
  const page = await context.newPage()
  context.on('page', (newPage) => tabs.push(newPage))
  page.on('pageerror', () => report.scriptErrors++)
  page.on('console', (message) => {
    if (/public-demo-only|qa-only-never-a-real-secret/.test(message.text())) report.scriptErrors++
  })
  await page.goto(base.href)
  await page.waitForSelector('#source')
  check(
    await page
      .locator('link[rel~="preconnect"],link[rel~="dns-prefetch"],link[rel~="prefetch"]')
      .evaluateAll((nodes) => nodes.every((node) => new URL(node.href).origin === location.origin)),
    'Third-party resource hint',
  )
  const lastOpen = {}
  async function navigate(target, id, action = 'click') {
    await assertLink(target, id)
    // Separate independent user gestures; the double-click test deliberately
    // sends both activations together with no delay in between.
    await delay(Math.max(0, (lastOpen[id] ?? 0) + 720 - Date.now()))
    const count = report.intercepted[id]
    const oldTabs = tabs.length
    armed = id
    try {
      const [popup] = await Promise.all([
        context.waitForEvent('page'),
        action === 'keyboard' ? target.press('Enter') : target[action](),
      ])
      await popup.waitForLoadState('domcontentloaded')
      check(popup.url() === urls[id], 'Unexpected popup destination')
      check(
        await popup.evaluate(() => window.opener === null && !document.referrer),
        'Opener or referrer was exposed',
      )
      await popup.close()
      await page.bringToFront()
      await frames(page)
      check(
        tabs.length === oldTabs + 1 && report.intercepted[id] === count + 1,
        'Expected a single popup and navigation',
      )
      check(
        page.url() === base.href && !report.unexpectedRequests,
        'Unexpected navigation or network activity',
      )
      lastOpen[id] = Date.now()
    } finally {
      armed = null
    }
  }
  async function finish() {
    check(
      await page.evaluate(
        () =>
          !window.__linkClipboard.reads &&
          !sessionStorage.length &&
          Object.keys(localStorage).every((key) => ['blackbox.theme', 'blackbox.reduce'].includes(key)),
      ),
      'Unexpected clipboard read or preference',
    )
    check(
      tabs.every((p) => p.isClosed()) && !report.unexpectedRequests && !report.scriptErrors,
      'Unexpected tab, request or runtime error',
    )
    await context.close()
  }
  return { page, context, navigate, finish, mobile }
}

async function assertLink(target, id) {
  await target.waitFor()
  const ok = await target.evaluate(
    (el, expected) =>
      el.tagName === 'A' &&
      el.getAttribute('href') === expected &&
      el.target === '_blank' &&
      el.relList.contains('noopener') &&
      el.relList.contains('noreferrer') &&
      !el.hasAttribute('ping') &&
      !el.hasAttribute('download'),
    urls[id],
  )
  check(ok, 'Anchor contract: ' + id)
}

async function copyLink(page, id, denied = false) {
  const count = await page.evaluate((deny) => {
    const mock = window.__linkClipboard
    mock.deny = deny
    mock.value = null
    return mock.writes
  }, denied)
  await page
    .locator('button[data-copy-url="' + id + '"]:visible')
    .last()
    .click()
  await page.waitForFunction((n) => window.__linkClipboard.writes > n, count)
  check(
    await page.evaluate(
      ([n, expect]) => window.__linkClipboard.writes === n + 1 && window.__linkClipboard.value === expect,
      [count, denied ? null : urls[id]],
    ),
    'Wrong clipboard payload or write count',
  )
  if (!denied) {
    await page.locator('.link-done:visible').first().waitFor()
  } else {
    const fallback = page.locator('.manual-url:visible').last()
    await fallback.waitFor()
    const usable = await fallback.evaluate((root, expected) => {
      const field = root.matches('input,textarea') ? root : root.querySelector('input,textarea')
      if (!field || field.value !== expected || !field.readOnly || field.disabled) return false
      return (
        field === document.activeElement &&
        field.selectionStart === 0 &&
        field.selectionEnd === expected.length
      )
    }, urls[id])
    check(usable, 'Manual copy must provide the complete selectable read-only address')
  }
  report.copies.push(id + (denied ? ' denied / manual' : ' allowed'))
}

// Decode the rendered symbol itself in memory. No screenshot file or external
// QR reader is used, and the expected URL does not come from image alt text.
async function decodeQr(page, skin, navigate) {
  const group = about(page).locator('details')
  check(!(await group.evaluate((el) => el.open)), 'QR should be collapsed initially')
  const summary = group.locator('summary')
  check((await summary.innerText()).includes('扫码访问抖音'), 'QR summary label')
  await summary.click()
  const image = group.locator('img.about-qr')
  await image.waitFor()
  check(
    await image.evaluate(async (el) => {
      await el.decode()
      return el.src.startsWith('data:image/')
    }),
    'QR must be generated locally',
  )
  const { data, info } = await sharp(await image.screenshot({ animations: 'disabled' }))
    .flatten({ background: '#fff' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const decoded = jsQR(new Uint8ClampedArray(data), info.width, info.height)
  check(decoded?.data === urls.douyin, 'Rendered QR did not decode to the exact public Douyin profile')
  report.qr.push(skin)
  await navigate(group.locator('.about-qr-link'), 'douyin')
  if (await group.isVisible()) await summary.click()
}

async function checkAbout(page, mobile = false) {
  const card = about(page)
  await card.waitFor()
  check(
    (await dialog(page).count()) === 1 && (await page.locator('dialog[open]').count()) === 1,
    'Expected one modal',
  )
  const title = await dialog(page).getAttribute('aria-label')
  const content = (await dialog(page).innerText()).replace(/\s+/g, ' ')
  check((title + ' ' + content).includes('关于 BLACKBOX'), 'About title')
  for (const phrase of [
    version,
    '给朋友写一封只有你们懂的信。',
    '趣味编码与古典密码适合游戏和学习。私密消息请使用口令加密。',
    'Designed & Developed by Sharky',
    '复制主页链接',
    '反馈问题',
  ]) {
    check(
      content.replace(/\s/g, '').includes(phrase.replace(/\s/g, '')),
      'Missing About component: ' + phrase,
    )
  }
  check((await card.locator('.about-site').count()) === 2, 'Two About calls to action')
  check(!(await card.locator('details').evaluate((el) => el.open)), 'About should start with QR collapsed')
  for (const id of ['repo', 'douyin', 'issues']) await assertLink(link(card, id), id)
  const rect = await dialog(page).boundingBox()
  if (mobile)
    check(
      rect.x >= 11 && rect.x + rect.width <= page.viewportSize().width - 11,
      'Mobile About dialog side margins',
    )
  check(await dialog(page).evaluate((el) => el.contains(document.activeElement)), 'Modal focus escaped')
}

async function helpBody(page) {
  await dialog(page).waitFor()
  const text = await dialog(page).innerText()
  for (const term of ['使用帮助', '传递文字', '古典密码', '口令加密', '剪贴板', '独立安全审计'])
    check(text.includes(term), 'Help lost ' + term)
  check(!(await about(page).count()), 'Help and About must be independent')
}

async function menus(page, skin) {
  stage = skin + ' help menu'
  const help = page.locator('.sysmenu').getByRole('button', { name: /^帮助/ })
  await help.click()
  await button(page.locator('.popup'), '使用帮助').click()
  await helpBody(page)
  await closeAll(page)
  await help.focus()
  await page.keyboard.press('ArrowDown')
  await button(page.locator('.popup'), '关于 BLACKBOX').press('Enter')
  await checkAbout(page)
  await page.keyboard.press('Escape')
  await hidden(dialog(page))
  await frames(page)
  check(await active(help), 'Return focus to menu trigger after About')
  if (skin === 'aqua') {
    await page.click('.apple')
    await checkAbout(page)
    await closeAll(page)
    await button(page.locator('.sysmenu'), 'BLACKBOX').click()
    await button(page.locator('.popup'), '关于 BLACKBOX').click()
    await checkAbout(page)
    await closeAll(page)
  }

  stage = skin + ' settings → about → settings'
  const original = page.viewportSize()
  await page.setViewportSize({ width: original.width, height: 440 })
  await page.click('.gear')
  const panel = dialog(page)
  const text = await panel.innerText()
  for (const term of ['外观', '减少动态', '恢复默认外观', '离线', '使用帮助', '快捷键', '关于 BLACKBOX']) {
    check(text.includes(term), 'Settings lost ' + term)
  }
  const item = button(panel, '关于 BLACKBOX')
  await item.scrollIntoViewIfNeeded()
  const scrollTop = async () =>
    item.evaluate((el) => {
      const scrolls = []
      for (let p = el.parentElement; p; p = p.parentElement) {
        if (
          p.scrollHeight > p.clientHeight + 1 &&
          ['auto', 'scroll'].includes(getComputedStyle(p).overflowY)
        ) {
          scrolls.push(Math.round(p.scrollTop))
        }
        if (p.tagName === 'DIALOG') break
      }
      return scrolls.reduce((a, b) => a + b, 0)
    })
  const before = await scrollTop()
  await item.click()
  await checkAbout(page)
  await about(page).locator('.about-close').click()
  await item.waitFor()
  await frames(page)
  check(await active(item), 'About closed without returning focus to the settings item')
  check(Math.abs(before - (await scrollTop())) <= 3, 'Settings scroll position changed')
  await closeAll(page)
  await page.setViewportSize(original)
  record(skin + ': menus, independent help, settings focus and scroll restoration (' + before + ' px)')
}

async function statusFlow(f, skin) {
  const { page: p, navigate, mobile } = f
  const source = p.locator('#source')
  const bar = status(p)
  const scope = skin + (mobile ? ' mobile' : ' desktop')
  stage = scope + ' status'
  await choose(p, skin)
  await source.fill('A🦈中')
  await output(p, '41 F0 9F A6 88 E4 B8 AD')
  check(
    /本地模式[\s\S]*3\s*个字符[\s\S]*8\s*字节/.test(await bar.innerText()),
    'Missing or reordered status counters',
  )
  const stars = bar.locator('.star-counter:visible')
  if (mobile) check(!(await stars.count()), 'Star snapshot should be hidden on narrow screens')
  else if (await stars.count()) {
    check(
      /★\s*\d+/.test(await stars.innerText()) &&
        /快照.*\d{4}-\d{2}-\d{2}/.test(await stars.getAttribute('title')),
      'Visible star snapshot lacks a count or date',
    )
    await link(bar, 'repo').hover()
    await bar.locator('.star-note').waitFor()
  }
  const entries = bar.locator('[data-link]:visible')
  check(
    (await entries.evaluateAll((els) => els.map((el) => el.dataset.link).join(','))) === 'repo,douyin',
    'Status author link order',
  )
  for (const id of ['repo', 'douyin']) {
    const anchor = link(bar, id)
    const rect = await anchor.boundingBox()
    const visible = await anchor.innerText()
    if (mobile) {
      check(rect.width >= 43.5 && rect.height >= 43.5, 'Mobile link hit area is below 44 CSS pixels')
      check(!/GitHub 仓库|抖音主页/.test(visible), 'Mobile status should show icons only')
      check(
        (await anchor.getAttribute('aria-label'))?.includes(id === 'repo' ? '仓库' : '抖音'),
        'Mobile destination must have an accessible label',
      )
    } else {
      check(visible.includes(id === 'repo' ? 'GitHub 仓库' : '抖音主页'), 'Missing desktop status link label')
      const hint = id === 'repo' ? '在新窗口打开 BLACKBOX 仓库' : '打开 Sharky 的抖音主页'
      check(
        (await anchor.getAttribute('title')) === hint || (await anchor.getAttribute('aria-label')) === hint,
        'Status tooltip',
      )
    }
    stage = scope + ' status link ' + id
    await navigate(anchor, id, mobile ? 'tap' : id === 'repo' ? 'dblclick' : 'keyboard')
  }
  check(
    (await source.inputValue()) === 'A🦈中' && (await p.locator('.desktop.' + skin).count()) === 1,
    'External navigation lost draft or skin',
  )
  check(
    (await p.locator('#result').inputValue()) === '41 F0 9F A6 88 E4 B8 AD',
    'External navigation changed output',
  )
  await source.fill('汉'.repeat(12345))
  await p.waitForFunction(() =>
    /12345\s*个汉字[\s\S]*37035\s*字节/.test(document.querySelector('.status').innerText),
  )
  check(
    await bar.evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 2 && document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    'Long status counters cause horizontal overflow',
  )
  await source.fill('晚安')
  await output(p, 'E6 99 9A E5 AE 89')
  if (mobile) {
    check(!/©\s*Sharky/.test(await bar.innerText()), 'Mobile signature should be hidden')
    check(!(await p.locator('.dock:visible,.xp-shortcuts:visible').count()), 'Desktop controls on mobile')
  } else {
    stage = scope + ' signature and QR'
    const signature = bar.locator('.byline')
    check(
      (await signature.innerText()).includes('© Sharky') &&
        (await signature.getAttribute('title')) === '关于 BLACKBOX',
      'Signature label or tooltip',
    )
    await signature.click()
    await checkAbout(p)
    await decodeQr(p, skin, navigate)
    if (!(await about(p).count())) await signature.click()
    await copyLink(p, 'douyin')
    await copyLink(p, 'douyin', true)
    await p.keyboard.press('Escape')
    await hidden(dialog(p))
    await frames(p)
    check(
      await bar.evaluate(
        (el) => el.contains(document.activeElement) && /©\s*Sharky/.test(document.activeElement.innerText),
      ),
      'Return focus to status signature',
    )
    for (const id of ['repo', 'douyin', 'issues']) {
      stage = scope + ' About navigation ' + id
      if (!(await about(p).count())) await signature.click()
      await navigate(link(about(p), id), id)
    }
    await closeAll(p)
    await menus(p, skin)
  }
  record(scope + ': status, destination order, real gestures, counters, draft preservation')
}

async function mobileFlow(f, skin) {
  const { page: p, navigate } = f
  await statusFlow(f, skin)
  stage = skin + ' mobile shortcut group'
  const panel = dialog(p)
  const palette = async () => {
    if (!(await panel.count())) await p.locator('.palette').tap()
    await panel.waitFor()
  }
  await palette()
  check((await panel.innerText()).includes('快捷方式'), 'Missing mobile shortcut group')
  for (const id of ['repo', 'douyin']) {
    await palette()
    check(
      (await panel.locator('[data-link="' + id + '"]:visible').count()) === 1,
      'Missing or duplicate mobile shortcut ' + id,
    )
    await navigate(link(panel, id), id, 'tap')
  }
  await palette()
  check(
    (await button(panel, '使用帮助').count()) === 1 && (await button(panel, '关于 BLACKBOX').count()) === 1,
    'Duplicate/incomplete mobile help',
  )
  await button(panel, '使用帮助').tap()
  await helpBody(p)
  await closeAll(p)
  await palette()
  await button(panel, '关于 BLACKBOX').tap()
  await checkAbout(p, true)
  await copyLink(p, 'douyin')
  await about(p).locator('.about-close').tap()
  await hidden(about(p))
  await closeAll(p)
  check((await p.inputValue('#source')) === '晚安', 'Mobile modal paths changed editor')
  record(skin + ' mobile: touch palette, help, About, QR initially collapsed, copy')
}

async function xpFlow(f) {
  const { page: p, navigate } = f
  stage = 'XP shortcut coverage'
  await choose(p, 'xp')
  check(!(await p.locator('.dock:visible').count()), 'XP must not render Dock')
  const shortcuts = p.locator('.xp-shortcuts .xp-shortcut')
  check(
    await shortcuts.evaluateAll((els) =>
      els.every((el) => {
        const rect = el.getBoundingClientRect()
        const top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
        return !rect.width || !rect.height || !el.contains(top)
      }),
    ),
    'Shortcut is above the main editor',
  )
  await p.click('.win-min')
  await hidden(p.locator('.window'))
  await shortcuts.first().waitFor()
  check((await shortcuts.count()) === 2, 'XP requires two desktop shortcuts')
  for (const [i, id] of ['repo', 'douyin'].entries()) {
    const target = shortcuts.nth(i)
    check(
      (await target.innerText()).includes(id === 'repo' ? 'GitHub 仓库' : '抖音主页'),
      'XP shortcut label',
    )
    const prior = report.intercepted[id]
    await target.click()
    await frames(p)
    check(
      report.intercepted[id] === prior && !report.unexpectedRequests,
      'Single desktop click must not open a tab',
    )
    check(
      await target.evaluate(
        (el) =>
          el === document.activeElement || el.matches('.selected,[aria-selected=true],[aria-pressed=true]'),
      ),
      'Single click did not select shortcut',
    )
    await navigate(target, id, i === 0 ? 'dblclick' : 'keyboard')
  }
  stage = 'XP start menu'
  const menu = p.locator('.start-popup')
  const start = async () => {
    if (!(await menu.isVisible())) await p.click('.start')
    await menu.waitFor()
  }
  for (const id of ['repo', 'douyin']) {
    await start()
    await navigate(link(menu, id), id)
  }
  await start()
  await button(menu, '关于 BLACKBOX').click()
  await checkAbout(p)
  await closeAll(p)
  if (await menu.isVisible()) await p.keyboard.press('Escape')
  await p.click('.task')
  await p.locator('#source').waitFor()
  check((await p.inputValue('#source')) === '晚安', 'XP minimize and restore lost draft')
  record('XP: behind-window shortcuts, select, double-click, Enter, Start links/About, restore')
}

async function reducedMotion(page) {
  const target = dock(page, 5)
  const iconSize = async () =>
    target.evaluate((el) => {
      const icon = el.querySelector('.icon,img,svg') || el
      const rect = icon.getBoundingClientRect()
      return [rect.width, rect.height, rect.y]
    })
  const origin = async () => page.locator('.dock').boundingBox()
  await page.mouse.move(0, 0)
  await page.waitForTimeout(300)
  const normal = await iconSize(),
    place = await origin()
  await target.hover()
  await page.waitForTimeout(350)
  const big = await iconSize(),
    after = await origin()
  check(big[0] > normal[0] * 1.08 && big[2] < normal[2], 'Dock hover should lift and enlarge the icon')
  check(
    Math.abs(after.x - place.x) <= 1 && Math.abs(after.width - place.width) <= 1,
    'Dock changed layout on hover',
  )
  await page.mouse.move(0, 0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForSelector('.bb-mascot[data-still=true]')
  await page.waitForTimeout(300)
  const rest = await iconSize()
  await target.hover()
  await page.waitForTimeout(350)
  const hover = await iconSize()
  check(
    rest.every((n, i) => Math.abs(n - hover[i]) < 1),
    'Reduced motion must suppress Dock transformations',
  )
  await page.mouse.move(0, 0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  record('Dock hover grows without reflow, reduced motion stays still')
}

async function dockFlow(f) {
  const { page: p, navigate } = f
  stage = 'Aqua Dock actions'
  const root = p.locator('.dock')
  const items = root.locator('.dock-item')
  check((await items.count()) === 6, 'Dock item count')
  for (const [i, name] of [
    '返回 BLACKBOX',
    '使用帮助',
    '作者名片',
    '抖音主页',
    'GitHub 仓库',
    '清空当前内容',
  ].entries()) {
    check(
      await items
        .nth(i)
        .evaluate(
          (el, label) =>
            [el.getAttribute('aria-label'), el.getAttribute('title'), el.textContent, el.dataset.tip].some(
              (t) => t?.includes(label),
            ),
          name,
        ),
      'Missing Dock accessible label ' + (i + 1),
    )
  }
  await reducedMotion(p)
  await p.fill('#source', '晚安')
  await p.click('.swap')
  await output(p, '晚安')
  const source = p.locator('#source')
  await source.focus()
  await source.evaluate((el) => el.setSelectionRange(3, 8))
  for (const minimize of [false, true]) {
    if (minimize) await p.click('.win-min')
    await dock(p, 1).click()
    await p.waitForFunction(() => document.activeElement?.id === 'source')
    check(
      await source.evaluate((el) => el.selectionStart === 3 && el.selectionEnd === 8),
      'Finder lost selection',
    )
    check(
      (await p.locator('[data-direction="decode"]').getAttribute('aria-pressed')) === 'true',
      'Finder changed mode',
    )
    check((await p.inputValue('#result')) === '晚安', 'Finder lost content')
  }
  await dock(p, 1).focus()
  await p.keyboard.press('Tab')
  check(await active(dock(p, 2)), 'Dock Tab order')
  await p.keyboard.press('Enter')
  await helpBody(p)
  await closeAll(p)
  await source.focus()
  await dock(p, 3).click()
  await checkAbout(p)
  for (let i = 0; i < 5; i++) {
    await p.keyboard.press(i % 2 ? 'Shift+Tab' : 'Tab')
    check(
      await dialog(p).evaluate((el) => el.contains(document.activeElement)),
      'Keyboard focus escaped modal',
    )
  }
  check(
    await dock(p, 4).evaluate((el) => {
      const r = el.getBoundingClientRect()
      return !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    }),
    'Background Dock still receives pointer input',
  )
  await about(p).locator('header button').click()
  await hidden(dialog(p))
  await p.waitForFunction(() => document.activeElement?.id === 'source')
  await navigate(dock(p, 4), 'douyin')
  await navigate(dock(p, 5), 'repo', 'keyboard')
  check(!(await dialog(p).count()), 'Dock external action opened Settings')
  const space = await root.evaluate((el) => {
    const r = el.getBoundingClientRect()
    for (let x = r.left + 3; x < r.right; x += 3) {
      if (document.elementFromPoint(x, r.top + r.height / 2) === el) return { x, y: r.top + r.height / 2 }
    }
    return null
  })
  check(space, 'No space between Dock icons')
  await p.mouse.click(space.x, space.y)
  await frames(p)
  check(!(await dialog(p).count()) && !report.unexpectedRequests, 'Empty Dock space triggered action')
  record('Aqua: Dock 1–5, text selection and direction, Tab/Enter, modal containment, empty-space click')

  stage = 'Dock trash cancellation and isolation'
  await p.click('.gear')
  await dialog(p).locator('input[type="checkbox"]').check()
  await closeAll(p)
  await p.evaluate(async () => {
    const key = 'blackbox:' + encodeURIComponent(new URL('.', location.href).href) + ':qa-sentinel'
    const testCache = await caches.open(key)
    await testCache.put('./test-only-cache-marker', new Response('kept'))
  })
  const trash = dock(p, 6)
  const confirm = async (cancel = false) => {
    await trash.click()
    const dismiss = button(dialog(p), '取消')
    await dismiss.waitFor()
    await frames(p)
    check(await active(dismiss), 'Trash should focus cancel by default')
    await button(dialog(p), cancel ? '取消' : '确认清空').click()
    await hidden(dialog(p))
    await frames(p)
  }
  await confirm(true)
  check(
    (await source.inputValue()) === 'E6 99 9A E5 AE 89' && (await p.inputValue('#result')) === '晚安',
    'Cancel changed ordinary content',
  )
  await confirm()
  check(await cleared(p), 'Trash did not clear ordinary fields')
  if (!(await trash.isDisabled())) {
    await trash.click()
    check(!(await dialog(p).count()), 'Trash asks for confirmation on empty content')
  }
  await p.click('.win-close')
  await hidden(p.locator('.window'))
  await dock(p, 1).click()
  await source.waitFor()
  check(await cleared(p), 'Reopen restored deleted text')

  stage = 'Dock trash invalidates a completed but undelivered crypto task'
  await p.click('[data-tab="secure"]')
  await source.fill('public-demo-only')
  await p.fill('#password', 'qa-only-never-a-real-secret')
  await confirm(true)
  check(
    (await source.inputValue()) === 'public-demo-only' &&
      (await p.inputValue('#password')) === 'qa-only-never-a-real-secret',
    'Cancel changed secure content',
  )
  await p.evaluate(() => {
    // Delay delivery only. No substitute cipher or fixed output is used.
    const original = crypto.subtle.encrypt.bind(crypto.subtle)
    Object.defineProperty(crypto.subtle, 'encrypt', {
      configurable: true,
      value: async (...args) => {
        const result = await original(...args)
        await new Promise((resolve) => {
          window.__resumeDelivery = resolve
        })
        delete crypto.subtle.encrypt
        return result
      },
    })
  })
  await p.click('#submit')
  await p.waitForFunction(() => typeof window.__resumeDelivery === 'function')
  await confirm()
  await p.evaluate(() => window.__resumeDelivery())
  await frames(p)
  check((await cleared(p)) && (await p.locator('#copy').isDisabled()), 'Old operation restored private data')
  check(
    await p.evaluate(async () => {
      const key = 'blackbox:' + encodeURIComponent(new URL('.', location.href).href) + ':qa-sentinel'
      return (
        localStorage['blackbox.theme'] === 'aqua' &&
        localStorage['blackbox.reduce'] === 'true' &&
        (await caches.has(key)) &&
        (await (await (await caches.open(key)).match('./test-only-cache-marker'))?.text()) === 'kept'
      )
    }),
    'Clearing content altered preferences or cache',
  )
  check((await p.locator('.desktop.aqua.secure').count()) === 1, 'Clear left active workspace')
  record(
    'Aqua Dock 6: cancel by default, confirm, ignore empty, clear active fields, invalidate native crypto completion, preserve preferences/cache',
  )

  stage = 'External link in private workspace'
  await source.fill('public-demo-only')
  await p.fill('#password', 'qa-only-never-a-real-secret')
  await p.locator('[aria-label="显示口令"]').click()
  await navigate(link(status(p), 'repo'), 'repo')
  if (!(await p.locator('.locked').count())) {
    await p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    report.privateVisibility = 'synthetic visibilitychange after intercepted navigation'
  } else report.privateVisibility = 'browser visibility event'
  await p.locator('.locked').waitFor()
  await button(p, '恢复草稿').click()
  check(
    (await source.inputValue()) === 'public-demo-only' &&
      !(await p.inputValue('#password')) &&
      (await p.getAttribute('#password', 'type')) === 'password',
    'Private draft or password lifecycle changed',
  )
  await p.click('[data-tab="fun"]')
  check(await cleared(p), 'Private content carried into fun workspace')
  record(
    'Private workspace external navigation sends only fixed URL, background masking and passphrase deletion',
  )
}

async function offline(f) {
  const { page: p, context } = f
  stage = 'Offline links copy and reconnect'
  const total = () => Object.values(report.intercepted).reduce((a, b) => a + b, 0)
  const before = total()
  await context.setOffline(true)
  await p.waitForFunction(() => !navigator.onLine)
  await hidden(p.locator('.status .star-counter'))
  const prompt = async () => {
    await dialog(p)
      .getByText(/当前离线，可复制链接稍后访问/)
      .first()
      .waitFor()
    check((await dialog(p).count()) === 1, 'Offline opened stacked dialogs')
  }
  for (const id of ['repo', 'douyin']) {
    await link(status(p), id).click()
    await prompt()
    await copyLink(p, id, id === 'douyin')
    await closeAll(p)
  }
  await dock(p, 3).click()
  await checkAbout(p)
  await link(about(p), 'issues').click()
  await prompt()
  await copyLink(p, 'issues')
  await closeAll(p)
  await context.setOffline(false)
  await p.waitForFunction(() => navigator.onLine)
  await p.waitForTimeout(800)
  check(before === total() && !report.unexpectedRequests, 'Offline links opened or were queued')
  record('Offline status and About links, three copy targets, manual selection, no queued tab on reconnect')
}

async function run() {
  browser = await chromium.launch({
    headless: true,
    args: [
      '--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE [::1]',
    ],
  })
  report.browser = browser.version()
  const desktop = await fixture()
  await statusFlow(desktop, 'xp')
  await xpFlow(desktop)
  await statusFlow(desktop, 'aqua')
  await dockFlow(desktop)
  await offline(desktop)
  await desktop.finish()
  const touch = await fixture(true)
  for (const skin of ['xp', 'aqua']) await mobileFlow(touch, skin)
  stage = 'Touch XP desktop shortcut'
  await touch.page.setViewportSize({ width: 1024, height: 768 })
  await choose(touch.page, 'xp')
  await touch.page.locator('.win-min').tap()
  await touch.navigate(touch.page.locator('.xp-shortcuts .xp-shortcut').first(), 'repo', 'tap')
  record('Touch emulation: a single tap opens the XP shortcut')
  await touch.finish()
}

try {
  await run()
  console.log(JSON.stringify({ passed: true, ...report }, null, 2))
} catch (error) {
  // Do not print Playwright call logs, which may contain a form value.
  const lines = Array.from(error.stack?.matchAll(/links\.mjs:(\d+):\d+/g) ?? [], (m) => m[1]).slice(0, 4)
  const reason =
    error.name === 'Error' && !error.message.includes('\n') ? error.message.slice(0, 125) : error.name
  console.error(JSON.stringify({ passed: false, stage, lines, reason, ...report }, null, 2))
  process.exitCode = 1
} finally {
  await browser?.close()
}
