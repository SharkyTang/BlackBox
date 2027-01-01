import sharp from 'sharp'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const base = 'docs/qa/final/'
const coords = JSON.parse(readFileSync(base + 'bounds.json'))
const measurements = []
const expected = {
  xp: {
    '.window': [60, 32, 1475, 938],
    '.left .box': [99, 443, 731, 709],
    '.right .box': [804, 443, 1438, 709],
    '#copy': [971, 737, 1294, 793],
    '.feedback': [92, 815, 1441, 868],
    '.status': [67, 892, 1469, 932],
  },
  aqua: {
    '.window': [41, 63, 1495, 901],
    '.left .box': [80, 448, 724, 697],
    '.right .box': [813, 448, 1458, 697],
    '#copy': [971, 711, 1321, 768],
    '.feedback': [77, 787, 1459, 832],
    '.status': [43, 851, 1493, 899],
  },
}
for (const skin of ['xp', 'aqua'])
  for (const mobile of [false, true]) {
    const id = skin + (mobile ? '-mobile-secure' : '-desktop-fun')
    const width = mobile ? 504 : 1536
    const [x0, y0] = skin === 'xp' ? [123, 83] : [732, 83]
    const pick = (x, y, X, Y) => [
      Math.round(((x - x0) * 504) / 548),
      Math.round(((y - y0) * 970) / 999),
      Math.round(((X - x0) * 504) / 548),
      Math.round(((Y - y0) * 970) / 999),
    ]
    const ref = mobile
      ? skin === 'xp'
        ? {
            '.banner': pick(132, 195, 662, 328),
            '.tabs': pick(132, 336, 661, 396),
            '.left .box': pick(149, 529, 647, 616),
            '#submit': pick(152, 733, 644, 795),
            '.right .box': pick(150, 852, 646, 953),
            '#copy': pick(263, 965, 536, 1012),
          }
        : {
            '.banner': pick(743, 199, 1267, 327),
            '.tabs': pick(745, 346, 1265, 401),
            '.left .box': pick(756, 531, 1257, 619),
            '#submit': pick(755, 734, 1258, 795),
            '.right .box': pick(756, 853, 1257, 952),
            '#copy': pick(870, 965, 1140, 1012),
          }
      : expected[skin]
    for (const [selector, target] of Object.entries(ref)) {
      const actual = coords[id][selector]
      const max = Math.max(...actual.map((n, i) => Math.abs(n - target[i])))
      const delta = mobile ? Math.round(((max * 390) / 504) * 10) / 10 : max
      measurements.push({
        id,
        selector,
        target,
        actual,
        maxDeltaCSS: delta,
        normalizedWidth: mobile ? 390 : width,
        pass: delta <= (mobile ? 6 : 8),
      })
    }
    const pair = base + id + '-compare.png'
    const regions = mobile
      ? [
          [0, 0, 504, 320],
          [0, 320, 504, 381],
          [0, 701, 504, 269],
        ]
      : [
          [55, 40, 552, 225],
          [61, 251, 550, 138],
          [65, 394, 527, 155],
          [793, 398, 565, 153],
          [963, 704, 398, 95],
          [64, 787, 521, 145],
        ]
    const layers = []
    let y = 0
    for (const [left, top, w, h] of regions) {
      for (let side = 0; side < 2; side++) {
        const input = await sharp(pair)
          .extract({ left: left + width * side, top, width: w, height: h })
          .png()
          .toBuffer()
        layers.push({ input, left: (mobile ? 508 : 570) * side, top: y })
      }
      y += h + 6
    }
    await sharp({ create: { width: mobile ? 1012 : 1136, height: y, channels: 3, background: '#ccd4df' } })
      .composite(layers)
      .png()
      .toFile(base + id + '-regions.png')
  }
writeFileSync(base + 'measurements.json', JSON.stringify(measurements, null, 2))
const bad = measurements.filter((m) => !m.pass)
console.log(measurements.length, 'areas;', bad)
assert.equal(bad.length, 0)
