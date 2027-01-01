// Capture the real controls and CSS animations at deterministic times.
// The page receives only public fixture input. No test API is built into the app.
import { chromium } from 'playwright'
import { spawnSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const url = process.env.URL || 'http://127.0.0.1:4188/'
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname))
const dir = 'docs/qa/motion'
await mkdir(dir, { recursive: true })
const { secure } = JSON.parse(await readFile('qa/vectors.json', 'utf8'))
const browser = await chromium.launch()
const frames = [],
  shots = [],
  timeline = []
const fps = 25
try {
  const page = await browser.newPage({
    viewport: { width: 1536, height: 1024 },
    deviceScaleFactor: 2,
    locale: 'zh-CN',
    permissions: ['clipboard-write'],
    reducedMotion: 'no-preference',
  })
  page.setDefaultTimeout(5000)
  const at = new Date('2026-01-01T02:24:00Z')
  await page.clock.install({ time: at })
  await page.clock.pauseAt(new Date(at.valueOf() + 1000))
  await page.goto(url)
  const box = page.locator('.bb-mascot:visible').first()
  const root = page.locator('#source')
  const result = page.locator('#result')
  const pass = page.locator('#password')
  await page.locator('[data-open="skin"]:visible').first().click()
  await page.locator('[data-skin="xp"]:visible').first().click()
  await page.clock.runFor(300)
  await box.locator('.bb-xp').waitFor()
  const clip = { x: 0, y: 0, width: 492, height: 130 }
  async function alignHeader() {
    await page.evaluate(() => window.scrollTo({ left: 0, top: 0, behavior: 'instant' }))
    const anchor = await box.boundingBox()
    clip.x = Math.round(anchor.x - 19)
    clip.y = Math.round(anchor.y - 16)
  }
  async function until(check, label) {
    for (let n = 0; n < 200; n++) {
      if (await check()) return
      await delay(25)
    }
    throw new Error('状态未出现 ' + label)
  }
  const action = async (value) => until(async () => (await box.getAttribute('data-action')) === value, value)
  const snap = () => page.screenshot({ clip, animations: 'allow', scale: 'device' })
  async function sample(ms, phase = 0) {
    const count = await box.evaluate(
      (el, time) => {
        const animations = el.getAnimations({ subtree: true })
        for (const animation of animations) {
          animation.pause()
          const finalStep = ['bb-close', 'bb-swallow'].includes(animation.animationName)
          animation.currentTime = finalStep ? time.local : time.total
        }
        return animations.length
      },
      { total: ms, local: ms - phase },
    )
    assert.ok(count, '应存在 CSS 动画')
    return snap()
  }
  async function sequence(name, label, duration, peak) {
    await action(name)
    await alignHeader()
    timeline.push({ label, name, at: frames.length / fps, duration })
    let phase = 0
    for (let ms = 0; ms < duration; ms += 1000 / fps) {
      if (name === 'encrypt' && ms >= 300 && !phase) {
        await page.clock.runFor(300)
        await until(async () => (await box.getAttribute('data-finish')) === 'true', '真实加密成功后关门')
        phase = 300
      }
      const frame = await sample(ms, phase)
      frames.push(frame)
      if (ms === peak) {
        shots.push(frame)
        await writeFile(dir + '/' + name + '.png', frame)
      }
    }
    await page.clock.runFor(duration - phase + 40)
    await action('idle')
    const resting = await snap()
    for (let i = 0; i < 11; i++) frames.push(resting)
  }
  await action('idle')
  await alignHeader()
  const first = await snap()
  for (let i = 0; i < 14; i++) frames.push(first)
  for (let ms = 0; ms < 8200; ms += 60) {
    await page.clock.runFor(60)
    if ((await box.getAttribute('data-action')) === 'blink') break
  }
  await sequence('blink', '待机眨眼', 160, 80)
  await page.locator('[data-tab="secure"]').click()
  await root.fill(secure.text)
  await sequence('input', '输入探头', 360, 160)
  await pass.fill(secure.passphrase)
  await page.locator('#submit').click()
  await until(async () => (await result.inputValue()).startsWith('BB1.'), '真实加密')
  await sequence('encrypt', '加密吞信', 565, 280)
  await page.locator('[data-direction="decode"]').click()
  await root.fill(secure.packet)
  await pass.fill(secure.passphrase)
  await page.locator('#submit').click()
  await action('decrypted')
  assert.equal(await result.inputValue(), secure.text)
  await sequence('decrypted', '解密吐信', 550, 360)
  await page.locator('#copy').click()
  await sequence('copy', '复制举旗', 750, 240)
  await pass.fill('PUBLIC-DEMO-INCORRECT')
  await page.locator('#submit').click()
  await action('error')
  assert.equal(await result.inputValue(), '')
  await sequence('error', '口令错误', 1100, 440)
  assert.equal(shots.length, 6)
  const { width, height } = await sharp(first).metadata()
  await sharp({ create: { width, height: height * 6, channels: 3, background: '#fff' } })
    .composite(shots.map((input, i) => ({ input, top: i * height, left: 0 })))
    .png()
    .toFile(dir + '/frames.png')
} finally {
  await browser.close()
}
const output = spawnSync(
  process.env.FFMPEG || 'ffmpeg',
  [
    '-loglevel',
    'error',
    '-y',
    '-f',
    'image2pipe',
    '-framerate',
    String(fps),
    '-vcodec',
    'png',
    '-i',
    'pipe:0',
    '-an',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '14',
    '-movflags',
    '+faststart',
    dir + '/mailbox.mp4',
  ],
  { input: Buffer.concat(frames) },
)
if (output.error) throw output.error
assert.equal(output.status, 0, output.stderr.toString())
await writeFile(
  dir + '/README.md',
  [
    '# 小信箱动效',
    '',
    '在 Chromium 的 XP 桌面主题中，通过实际输入、BB1 加密解密、写入剪贴板和错误口令触发六种反应。使用 qa/vectors.json 公开样本。',
    'Playwright 冻结页面计时，逐帧采样运行中应用的 CSS 动画。空闲等待已缩短，视频不反映设备运算耗时。画面仅裁取横幅左侧，音轨为空。',
    '',
    '[播放视频](mailbox.mp4) · [六帧长图](frames.png) · ' +
      fps +
      ' fps · ' +
      (frames.length / fps).toFixed(2) +
      ' 秒',
    '',
    '|视频时间|动作|关键帧|',
    '|---|---|---|',
    ...timeline.map(
      ({ at, label, name }) => '|' + at.toFixed(2) + ' 秒|' + label + '|[' + name + '](' + name + '.png)|',
    ),
    '',
    '运行本地生产预览后，用 `URL=http://127.0.0.1:4188/ node tests/visual/motion.mjs` 复现。需要 Chromium 和带 libx264 编码器的 FFmpeg。',
    '',
  ].join('\n'),
)
console.log(
  'Motion verified',
  timeline.map((v) => v.name),
  frames.length + ' frames',
)
