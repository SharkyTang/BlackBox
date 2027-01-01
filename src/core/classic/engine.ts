export type ClassicId = 'caesar' | 'vigenere' | 'atbash' | 'rail-fence' | 'bacon26' | 'enigma'
export type ClassicOptions = {
  shift: number
  key: string
  rails: number
  rotors: string[]
  reflector: string
  start: string
  rings: string
  plugboard: string
}

export const defaultClassic: ClassicOptions = {
  shift: 3,
  key: 'LEMON',
  rails: 3,
  rotors: ['I', 'II', 'III'],
  reflector: 'B',
  rings: 'AAA',
  start: 'AAA',
  plugboard: '',
}
export const classicModes: { id: ClassicId; name: string; example: string; hint: string }[] = [
  {
    id: 'caesar',
    name: '凯撒',
    example: 'Abc XyZ!',
    hint: '英文字母循环移位，大小写保留，其他字符原样显示。',
  },
  {
    id: 'vigenere',
    name: '维吉尼亚',
    example: 'ATTACK AT DAWN',
    hint: '按密钥逐字移位。只有英文字母消耗密钥，保留大小写。',
  },
  {
    id: 'atbash',
    name: '阿特巴什',
    example: 'Hello, Z!',
    hint: '英文字母镜像配对，保留大小写。正反向操作相同。',
  },
  {
    id: 'rail-fence',
    name: '栅栏',
    example: 'WEAREDISCOVEREDFLEEATONCE',
    hint: '按字素簇折返排列后逐轨读取，保留空格和标点。',
  },
  {
    id: 'bacon26',
    name: '培根',
    example: 'ABZ',
    hint: '26 字母版只接受英文字母和空白，统一大写与词间空格。',
  },
  {
    id: 'enigma',
    name: '恩尼格玛',
    example: 'AAAAA',
    hint: '英文统一大写，空格不步进。用相同初始设置还原。',
  },
]

export type ClassicStep = {
  from: string
  to: string
  detail: string
  key?: string
  row?: number
  column?: number
  windows?: string
  path?: string
}
export type ClassicResult = {
  text: string
  steps: ClassicStep[]
  total: number
  warning?: string
  end?: string
}
const LIMIT = 96
export const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const rank = (ch: string) => ch.charCodeAt(0) - 65
const mod = (n: number) => ((n % 26) + 26) % 26
const lettersOnly = /^[A-Za-z]+$/
const noLetters = '未转换任何字符。此方式只处理英文字母，可改用 UTF-8 HEX。'
const noChange = '当前设置下内容没有变化，请注意原文仍然可见。'
const size = (s: string) => new TextEncoder().encode(s).length

function substitute(
  mode: 'caesar' | 'atbash' | 'vigenere',
  input: string,
  decode: boolean,
  options: ClassicOptions,
): ClassicResult {
  const { shift, key } = options
  if (mode === 'caesar' && (!Number.isInteger(shift) || shift < 0 || shift > 25))
    throw new Error('凯撒位移必须是 0 到 25 的整数。')
  if (mode === 'vigenere' && !lettersOnly.test(key)) throw new Error('请输入密钥，只能包含英文字母 A–Z。')
  const keyword = mode === 'vigenere' ? key.toUpperCase() : ''
  let used = 0,
    total = 0,
    text = ''
  const steps: ClassicStep[] = []
  for (const from of input) {
    const record = steps.length < LIMIT
    total++
    if (!lettersOnly.test(from)) {
      text += from
      if (record) steps.push({ from, to: from, detail: '非英文字母，保留原样。' })
      continue
    }
    const upper = from.toUpperCase()
    const n = rank(upper)
    const k = keyword ? keyword[used % keyword.length] : undefined
    const distance = k ? rank(k) : shift
    const mapped = mode === 'atbash' ? 25 - n : mod(n + (decode ? -distance : distance))
    const to = from === upper ? alphabet[mapped] : alphabet[mapped].toLowerCase()
    text += to
    used++
    if (record) {
      const detail =
        mode === 'atbash'
          ? '镜像位置 25 − ' + n + ' = ' + mapped
          : (k ? '密钥 ' + k + ' · ' : '') +
            n +
            (decode ? ' − ' : ' + ') +
            distance +
            ' ≡ ' +
            mapped +
            ' (mod 26)'
      steps.push({ from, to, key: k, detail })
    }
  }
  const warning = !total
    ? undefined
    : !used
      ? noLetters
      : input === text
        ? noChange
        : used !== total
          ? '非英文字母将原样显示。'
          : undefined
  return { text, steps, total, warning }
}

function fence(input: string, decode: boolean, rails: number): ClassicResult {
  if (!Number.isInteger(rails) || rails < 2 || rails > 32) throw new Error('栅栏轨数必须是 2 到 32 的整数。')
  if (typeof Intl.Segmenter !== 'function')
    throw new Error('此浏览器无法安全拆分字素簇，请升级浏览器或改用 UTF-8 HEX。')
  const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' })
  const cells = Array.from(segmenter.segment(input), (p) => p.segment)
  const tracks = Array.from({ length: rails }, (): number[] => [])
  const cycle = 2 * (rails - 1)
  for (let col = 0; col < cells.length; col++) {
    const pos = col % cycle
    tracks[Math.min(pos, cycle - pos)].push(col)
  }
  const output: string[] = new Array(cells.length)
  const steps: ClassicStep[] = []
  let offset = 0
  tracks.forEach((indices, row) => {
    for (const column of indices) {
      const source = decode ? offset : column
      const target = decode ? column : offset
      const from = cells[source]
      output[target] = from
      if (steps.length < LIMIT)
        steps.push({
          from,
          to: from,
          row,
          column,
          detail: '第 ' + (row + 1) + ' 轨 · 从第 ' + (source + 1) + ' 个字素移至第 ' + (target + 1) + ' 位',
        })
      offset++
    }
  })
  const text = output.join('')
  let index = 0
  for (const cell of segmenter.segment(text)) {
    if (cell.segment !== output[index++])
      throw new Error('重新排列后字素边界改变，无法无损还原。请改用 UTF-8 HEX。')
  }
  const warning = !cells.length
    ? undefined
    : cells.length <= rails
      ? '字素数未超过轨数，内容没有变化。'
      : input === text
        ? noChange
        : undefined
  return { text, steps, total: offset, warning }
}

function bacon(input: string, decode: boolean): ClassicResult {
  if (!input) return { text: '', total: 0, steps: [] }
  if (!input.trim()) throw new Error('请至少输入一个英文字母或一组编码。')
  const steps: ClassicStep[] = []
  let total = 0
  const bad = !decode && input.search(/[^A-Za-z\s]/)
  if (typeof bad === 'number' && bad >= 0)
    throw new Error('第 ' + (bad + 1) + ' 个字符不是英文字母或空白，请改用 UTF-8 HEX。')
  const words = input.trim().split(decode ? '/' : /\s+/)
  const text = words
    .map((word, i) => {
      if (!word.trim()) throw new Error('第 ' + (i + 1) + ' 个单词为空，请检查 / 分隔符。')
      const tokens = decode ? word.trim().split(/\s+/) : Array.from(word)
      return tokens
        .map((token) => {
          total++
          if (decode && !/^[ABab]{5}$/.test(token))
            throw new Error('第 ' + total + ' 组必须正好由 5 个 A 或 B 组成。')
          const from = token.toUpperCase()
          const index = decode ? parseInt(from.replaceAll('A', '0').replaceAll('B', '1'), 2) : rank(from)
          if (index > 25) throw new Error('第 ' + total + ' 组超出 26 字母范围，最大为 BBAAB。')
          const bits = index.toString(2).padStart(5, '0')
          const to = decode ? alphabet[index] : bits.replaceAll('0', 'A').replaceAll('1', 'B')
          if (steps.length < LIMIT)
            steps.push({ from, to, detail: '第 ' + (i + 1) + ' 个词 · 序号 ' + index + ' · 二进制 ' + bits })
          return to
        })
        .join(decode ? '' : ' ')
    })
    .join(decode ? ' ' : ' / ')
  return { text, total, steps }
}

// Standard wide B/C reflectors and I–V wheels. Turnover is the visible window
// letter before stepping. Reference: https://enigmamuseum.com/rotwirg.htm
function wheel(wiring: string, turnover: string) {
  const forward = Array.from(wiring, rank)
  const reverse = Array.from(alphabet, (ch) => wiring.indexOf(ch))
  return { forward, reverse, turnover: rank(turnover) }
}
const wheels: Record<string, ReturnType<typeof wheel>> = {
  I: wheel('EKMFLGDQVZNTOWYHXUSPAIBRCJ', 'Q'),
  II: wheel('AJDKSIRUXBLHWTMCQGZNPYFVOE', 'E'),
  III: wheel('BDFHJLCPRTXVZNYEIWGAKMUSQO', 'V'),
  IV: wheel('ESOVPZJAYQUIRHXLNFTGKDCMWB', 'J'),
  V: wheel('VZBRGITYUPSDNHLXAWMJQOFECK', 'Z'),
}
export const wheelNames = Object.keys(wheels)
const mirrors = { B: 'YRUHQSLDPXNGOKMIEBFZCWVJAT', C: 'FVPJIAOYEDRZXWGCTKUQSBNMHL' }

function wiring(plugboard: string) {
  const board = Array.from(alphabet, rank)
  const pairs = plugboard.trim() ? plugboard.trim().split(/\s+/) : []
  if (pairs.length > 10) throw new Error('插线最多允许 10 对。')
  pairs.forEach((pair, i) => {
    if (!/^[A-Za-z]{2}$/.test(pair))
      throw new Error('第 ' + (i + 1) + ' 对插线应有两个英文字母，多对用空格分隔。')
    const [a, b] = Array.from(pair.toUpperCase(), rank)
    if (a === b || board[a] !== a || board[b] !== b)
      throw new Error('第 ' + (i + 1) + ' 对插线有重复字母。每个字母只能接一次。')
    board[a] = b
    board[b] = a
  })
  return board
}

function machine(input: string, options: ClassicOptions): ClassicResult {
  const { rotors, reflector, rings, start, plugboard } = options
  if (rotors.length !== 3 || new Set(rotors).size !== 3 || rotors.some((r) => !wheelNames.includes(r)))
    throw new Error('请从 I 到 V 中选择三个不同的转子。')
  if (reflector !== 'B' && reflector !== 'C') throw new Error('请选择反射器 B 或 C。')
  if (!/^[A-Za-z]{3}$/.test(rings)) throw new Error('环位应为三个英文字母，如 AAA。')
  if (!/^[A-Za-z]{3}$/.test(start)) throw new Error('初始窗位应为三个英文字母，如 AAA。')
  const board = wiring(plugboard)
  const bad = input.search(/[^A-Za-z ]/)
  if (bad >= 0) throw new Error('第 ' + (bad + 1) + ' 个字符不是英文字母或空格，请改用 UTF-8 HEX。')
  const stack = rotors.map((name) => wheels[name])
  const pos = Array.from(start.toUpperCase(), rank)
  const ring = Array.from(rings.toUpperCase(), rank)
  const windows = () => pos.map((p) => alphabet[p]).join('')
  const mirror = mirrors[reflector]
  const steps: ClassicStep[] = []
  let text = ''

  function route(x: number, index: number, direction: 'forward' | 'reverse') {
    const offset = pos[index] - ring[index]
    return mod(stack[index][direction][mod(x + offset)] - offset)
  }

  for (const from of input.toUpperCase()) {
    const record = steps.length < LIMIT
    if (from === ' ') {
      text += from
      if (record) steps.push({ from, to: from, windows: windows(), detail: '空格原样保留，转子不动。' })
      continue
    }
    // Both pawls look at the pre-keypress state. Even if both engage, the
    // middle wheel moves only once. Ring offsets affect routing, not turnover.
    const middle = pos[1] === stack[1].turnover
    const right = pos[2] === stack[2].turnover
    if (middle) pos[0] = mod(pos[0] + 1)
    if (middle || right) pos[1] = mod(pos[1] + 1)
    pos[2] = mod(pos[2] + 1)
    let x = board[rank(from)]
    let path = record ? from + alphabet[x] : ''
    for (let j = 2; j >= 0; j--) {
      x = route(x, j, 'forward')
      if (record) path += alphabet[x]
    }
    x = rank(mirror[x])
    if (record) path += alphabet[x]
    for (let j = 0; j < 3; j++) {
      x = route(x, j, 'reverse')
      if (record) path += alphabet[x]
    }
    const to = alphabet[board[x]]
    text += to
    if (record)
      steps.push({
        from,
        to,
        windows: windows(),
        path: path + to,
        detail: middle
          ? '中轮到达进位点，左、中、右轮同时步进。'
          : right
            ? '右轮到达进位点，中、右轮步进。'
            : '右轮步进一步。',
      })
  }
  return {
    text,
    steps,
    end: windows(),
    total: input.length,
    warning: input && text === input ? noChange : undefined,
  }
}

export function convertClassic(
  id: ClassicId,
  input: string,
  decode: boolean,
  options: ClassicOptions = defaultClassic,
): ClassicResult {
  const max = decode && id === 'bacon26' ? 393216 : 65536
  if (input.length > max || size(input) > max)
    throw new Error('输入过长，最多支持 ' + max / 1024 + ' KiB，请分段处理。')
  if (/[\ud800-\udfff]/u.test(input)) throw new Error('存在不完整的 Unicode 字符，请检查输入。')
  switch (id) {
    case 'caesar':
    case 'vigenere':
    case 'atbash':
      return substitute(id, input, decode, options)
    case 'rail-fence':
      return fence(input, decode, options.rails)
    case 'enigma':
      return machine(input, options)
    case 'bacon26': {
      const result = bacon(input, decode)
      if (decode && result.text.length > 65536) throw new Error('还原内容超过 64 KiB，请分段处理。')
      return result
    }
  }
}
