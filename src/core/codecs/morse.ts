import { decodeUtf8, encodeUtf8 } from './bytes'

const symbols = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const codes = [
  '.-',
  '-...',
  '-.-.',
  '-..',
  '.',
  '..-.',
  '--.',
  '....',
  '..',
  '.---',
  '-.-',
  '.-..',
  '--',
  '-.',
  '---',
  '.--.',
  '--.-',
  '.-.',
  '...',
  '-',
  '..-',
  '...-',
  '.--',
  '-..-',
  '-.--',
  '--..',
  '-----',
  '.----',
  '..---',
  '...--',
  '....-',
  '.....',
  '-....',
  '--...',
  '---..',
  '----.',
]
const book = new Map(Array.from(symbols, (c, i) => [c, codes[i]] as const))
for (const [c, code] of Object.entries({
  '.': '.-.-.-',
  ',': '--..--',
  ':': '---...',
  '?': '..--..',
  "'": '.----.',
  '-': '-....-',
  '/': '-..-.',
  '(': '-.--.',
  ')': '-.--.-',
  '"': '.-..-.',
  '=': '-...-',
  '+': '.-.-.',
  '@': '.--.-.',
}))
  book.set(c, code)
const reverse = new Map(Array.from(book, ([c, v]) => [v, c] as const))

function normalMorse(value: string, decode: boolean) {
  if (decode) {
    if (value.startsWith('M1.')) throw new Error('这是 M1. 消息，请切换至 UTF-8 HEX 扩展。')
    const words = value.trim().split('/')
    let group = 0
    return words
      .map((word, index) => {
        if (!word.trim()) throw new Error('第 ' + (index + 1) + ' 个词为空，请核对分隔符 /。')
        return word
          .trim()
          .split(/\s+/)
          .map((token) => {
            const char = reverse.get(token)
            group++
            if (!char) throw new Error('第 ' + group + ' 组摩斯码无效，请核对点划。')
            return char
          })
          .join('')
      })
      .join(' ')
  }
  let position = 0
  const tokens: string[] = []
  let space = false
  for (const char of value) {
    position++
    if (/\s/.test(char)) {
      space = tokens.length > 0
      continue
    }
    const code = book.get(/[a-z]/.test(char) ? char.toUpperCase() : char)
    if (!code) throw new Error('第 ' + position + ' 个字符不支持标准摩斯，请切换至 UTF-8 HEX 扩展。')
    if (space) tokens.push('/')
    space = false
    tokens.push(code)
  }
  if (!tokens.length) throw new Error('标准摩斯会归一空白，请输入字母、数字或切换至扩展。')
  return tokens.join(' ')
}

export function morse(value: string, decode: boolean, extended: boolean) {
  if (!extended) return normalMorse(value, decode)
  if (!decode) {
    const tokens: string[] = []
    for (const byte of encodeUtf8(value)) {
      for (const c of byte.toString(16).toUpperCase().padStart(2, '0')) tokens.push(book.get(c)!)
    }
    return 'M1.' + tokens.join(' ')
  }
  if (!value.startsWith('M1.')) throw new Error('请使用带 M1. 前缀的 UTF-8 HEX 扩展。')
  const groups = value.slice(3).trim().split(/\s+/)
  if (groups.length % 2) throw new Error('摩斯扩展每字节应有两组，请补全末组。')
  const bytes = new Uint8Array(groups.length / 2)
  groups.forEach((token, i) => {
    const c = reverse.get(token)
    if (!c || !/^[0-9A-F]$/.test(c)) throw new Error('第 ' + (i + 1) + ' 组应为 0–F 的摩斯码。')
    bytes[i >> 1] = (bytes[i >> 1] << 4) + parseInt(c, 16)
  })
  return decodeUtf8(bytes)
}
