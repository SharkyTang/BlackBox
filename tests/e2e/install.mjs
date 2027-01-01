import { chromium } from 'playwright'
import { existsSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import assert from 'node:assert/strict'
const base = process.env.URL || 'http://127.0.0.1:4188/'
assert.equal(new URL(base).hostname, '127.0.0.1')
const local =
  homedir() +
  '/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
const executablePath =
  process.env.CHROME || (existsSync(chromium.executablePath()) ? chromium.executablePath() : local)
// Isolate the installation from existing browser profiles and operating-system shortcuts.
const ctx = await chromium.launchPersistentContext('', {
  viewport: null,
  headless: true,
  executablePath,
  args: ['--disable-os-integration-for-testing', '--no-first-run'],
})
const page = ctx.pages()[0]
const cdp = await ctx.newCDPSession(page)
const app = { manifestId: base }
const report = {
  browser: ctx.browser()?.version(),
  kind: 'temporary Chrome for Testing profile, headless, OS integration disabled',
}
let installed = false
try {
  await page.goto(base)
  await page.waitForSelector('[data-ready=true]')
  report.installability = await cdp.send('Page.getInstallabilityErrors')
  console.log(report.installability)
  await cdp.send('PWA.install', { ...app, installUrlOrBundleUrl: base })
  installed = true
  report.installed = true
  report.preference = 'independent window selected with PWA.changeAppUserSettings'
  await cdp.send('PWA.changeAppUserSettings', { ...app, displayMode: 'standalone' })
  console.log('installed')
  for (const offline of [false, true]) {
    if (offline) {
      await cdp.send('Network.clearBrowserCache')
      await ctx.setOffline(true)
    }
    const [p] = await Promise.all([ctx.waitForEvent('page', { timeout: 6000 }), cdp.send('PWA.launch', app)])
    await p.waitForSelector('#source', { timeout: 6000 })
    await p.setViewportSize({ width: 1366, height: 768 })
    await p.fill('#source', '晚安')
    await p.waitForTimeout(500)
    const online = await p.evaluate(() => navigator.onLine)
    assert.equal(online, !offline)
    const standalone = await p.evaluate(() => matchMedia('(display-mode: standalone)').matches)
    const hex = (await p.inputValue('#result')) === 'E6 99 9A E5 AE 89'
    console.log({ offline, standalone, hex })
    assert.ok(standalone && hex)
    report[offline ? 'offline' : 'online'] = { standalone, hex, navigatorOnline: online }
    await p.screenshot({ path: 'docs/qa/installed-' + (offline ? 'offline' : 'online') + '.png' })
    await p.close()
  }
} finally {
  try {
    await ctx.setOffline(false)
    if (installed) {
      await cdp.send('PWA.uninstall', app)
      report.uninstalled = true
    }
  } finally {
    await ctx.close()
    writeFileSync('docs/qa/install.json', JSON.stringify(report, null, 2))
  }
}
