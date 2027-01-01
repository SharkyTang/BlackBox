// Extract only independent decorative sprites from the supplied, unmodified originals.
import sharp from 'sharp'
import { join } from 'node:path'
const sources = ['01-XP.png', '02-Aqua.png', '03-Mobile.png']
const sheet = [
  {
    banner: [574, 128, 1223, 246],
    palette: [1252, 151, 1309, 202],
    settings: [1365, 151, 1421, 202],
    fun: [114, 260, 168, 306],
    lock: [357, 262, 392, 303],
    pen: [116, 402, 157, 441],
    mail: [822, 405, 867, 438],
    swap: [748, 557, 788, 594],
    paste: [125, 739, 161, 778],
    clear: [286, 741, 324, 777],
    copy: [1054, 742, 1094, 782],
    info: [108, 823, 145, 859],
    system: [22, 980, 62, 1017],
    sound: [1392, 982, 1428, 1016],
    left: [0, 0, 59, 971],
    right: [1477, 0, 1536, 971],
    top: [0, 0, 1536, 31],
    base: [0, 941, 1536, 971],
  },
  {
    banner: [571, 120, 1233, 239],
    palette: [1262, 136, 1326, 188],
    settings: [1393, 134, 1454, 191],
    fun: [103, 255, 154, 301],
    lock: [369, 254, 408, 297],
    pen: [102, 402, 141, 441],
    mail: [834, 403, 881, 439],
    swap: [747, 550, 792, 599],
    paste: [122, 715, 161, 756],
    clear: [318, 718, 362, 756],
    copy: [1056, 718, 1100, 758],
    info: [94, 789, 132, 828],
    system: [26, 0, 53, 30],
    left: [0, 33, 37, 1024],
    right: [1499, 33, 1536, 1024],
    top: [0, 33, 1536, 61],
    base: [0, 911, 1536, 929],
    wave1: [0, 903, 466, 1024],
    wave2: [1064, 903, 1536, 1024],
    finder: [517, 938, 581, 1002],
    safari: [600, 938, 668, 1004],
    stamp: [685, 935, 751, 1004],
    music: [770, 936, 839, 1004],
    picture: [855, 939, 928, 1002],
    trash: [961, 938, 1023, 1004],
  },
  {
    banner: [136, 198, 659, 324],
    palette: [1165, 111, 1243, 175],
    fun: [788, 352, 827, 390],
    lock: [1052, 350, 1087, 391],
    eye: [1204, 680, 1244, 707],
    copy: [930, 969, 968, 1006],
  },
]
for (const [i, s] of sheet.entries()) {
  const src = join(process.argv[2], sources[i])
  for (const [name, [left, top, x, y]] of Object.entries(s)) {
    const width = x - left,
      height = y - top,
      path = 'src/assets/' + ['xp', 'aqua', 'mobile'][i] + '-' + name + '.png'
    const clip = sharp(src).extract({ left, top, width, height })
    if (['top', 'base', 'left', 'right', 'banner', 'wave1', 'wave2'].includes(name)) {
      await clip.png().toFile(path)
      continue
    }
    const data = await clip.ensureAlpha().raw().toBuffer()
    const blue = ['copy'].includes(name) && i !== 2
    const seen = new Set(),
      queue = []
    for (let x = 0; x < width; x++) queue.push(x, width * (height - 1) + x)
    for (let y = 0; y < height; y++) queue.push(y * width, y * width + width - 1)
    while (queue.length) {
      const n = queue.pop()
      if (seen.has(n) || n < 0 || n >= width * height) continue
      seen.add(n)
      const p = n * 4,
        r = data[p],
        g = data[p + 1],
        b = data[p + 2]
      let outside = blue
        ? b - r > 108 && r < 106
        : name === 'system' && i === 0
          ? g - r > 22 && g - b > 27
          : name === 'sound'
            ? b - r > 85
            : (Math.min(r, g, b) > 145 && Math.max(r, g, b) - Math.min(r, g, b) < 85) ||
              (name === 'fun' && i === 1 && b - r > 105)
      if (!outside) continue
      data[p + 3] = 0
      queue.push(n - width, n + width)
      if (n % width) queue.push(n - 1)
      if (n % width < width - 1) queue.push(n + 1)
    }
    const masks = {
      stamp: 'M4 15L54 2 65 55 14 67Z',
      music: 'M33 6A30 30 0 1 0 34 6 M30 3V28H57V3Z',
      picture: 'M5 10L64 2 71 52 11 61Z',
      trash: 'M3 12Q17 -5 57 8L53 55Q34 69 11 56Z',
      safari: 'M33 3A30 30 0 1 0 34 3',
      finder: 'M3 8H61V55H3Z M29 22L40 0H43L32 24 45 64H41Z',
    }
    if (masks[name]) {
      const silhouette =
        '<svg width="' +
        width +
        '" height="' +
        height +
        '" xmlns="http://www.w3.org/2000/svg"><path d="' +
        masks[name] +
        '" fill="white"/></svg>'
      await clip
        .composite([{ input: Buffer.from(silhouette), blend: 'dest-in' }])
        .png()
        .toFile(path)
      continue
    }
    await sharp(data, { raw: { width, height, channels: 4 } })
      .png()
      .toFile(path)
  }
}
