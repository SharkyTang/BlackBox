import { base64, checkScalars, decodeUtf8, encodeUtf8, readBase64 } from './bytes'
import { mojibake } from './legacy'
import { morse } from './morse'

export type CodecId =
  | 'hex'
  | 'binary'
  | 'octal'
  | 'decimal'
  | 'base64'
  | 'unicode'
  | 'morse'
  | 'emoji'
  | 'mojibake'
export interface CodecOptions {
  extended: boolean
  latin1: boolean
}
export interface CodecResult {
  text: string
  warning?: string
}

export const codecModes: { id: CodecId; name: string; hint: string; example: string }[] = [
  { id: 'hex', name: 'HEX 十六进制', hint: 'HEX 编码无需口令即可还原。', example: '晚安' },
  { id: 'binary', name: 'Binary 二进制', hint: '每个 UTF-8 字节写成 8 位二进制，可逆。', example: 'A' },
  {
    id: 'octal',
    name: 'Octal 八进制',
    hint: '每个 UTF-8 字节写成 3 位八进制（000–377），可逆。',
    example: 'GO!',
  },
  { id: 'decimal', name: 'Decimal 十进制', hint: 'UTF-8 字节用空格分隔（0–255），可逆。', example: '晚安' },
  { id: 'base64', name: 'Base64', hint: '标准 Base64 可逆，解码时请保留末尾补位。', example: 'A🦈中' },
  {
    id: 'unicode',
    name: 'Unicode 码点',
    hint: '每个 Unicode 码点写成 U+ 和 4–6 位十六进制，可逆。',
    example: 'A🦈中',
  },
  {
    id: 'morse',
    name: 'Morse 摩斯电码',
    hint: '标准摩斯支持英文字母、数字和部分标点，统一大写并归一空白。',
    example: 'SOS',
  },
  { id: 'emoji', name: 'Emoji 编码', hint: 'EM1. 每字节对应两个表情，按整组可逆。', example: 'A' },
  {
    id: 'mojibake',
    name: '乱码转换',
    hint: '按所选字符集误读 UTF-8 字节，只输出可无损往返的结果。',
    example: '你好',
  },
]

const segmenter =
  typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : undefined

export function countText(input: string) {
  checkScalars(input)
  let chars = 0
  if (/^[\x00-\x7F]*$/.test(input)) {
    chars = input.length - (input.match(/\r\n/g)?.length ?? 0)
  } else if (segmenter) {
    for (const _part of segmenter.segment(input)) chars++
  } else {
    // Compatibility fallback for combining marks, flags, skin tones and ZWJ emoji.
    const clusters =
      /\r\n|\p{Regional_Indicator}{2}|.[\p{Mark}\p{Emoji_Modifier}]*(?:\u200d.[\p{Mark}\p{Emoji_Modifier}]*)*/gsu
    while (clusters.exec(input)) chars++
  }
  return { chars, bytes: encodeUtf8(input).length, han: /^\p{Script=Han}+$/u.test(input) }
}

const emoji = Array.from('😀😃😄😁😆😅😂🤣😊😇🙂🙃😉😌😍🥰')
const emojiValue = new Map(emoji.map((symbol, i) => [symbol, i]))
function emojiCodec(value: string, decode: boolean) {
  if (!decode) {
    let result = 'EM1.'
    for (const byte of encodeUtf8(value)) result += emoji[byte >> 4] + emoji[byte & 15]
    return result
  }
  if (!value.startsWith('EM1.')) throw new Error('Emoji 版本不正确，请使用 EM1. 前缀。')
  const data = new Uint8Array(Math.min(value.length, MAX_BYTES))
  let n = 0
  for (const symbol of value.slice(4)) {
    const digit = emojiValue.get(symbol)
    if (digit === undefined) throw new Error('第 ' + (n + 1) + ' 个表情不在 EM1. 字典中。')
    if (n >= data.length * 2) throw new Error(sizeError)
    data[n >> 1] = (data[n >> 1] << 4) + digit
    n++
  }
  if (!n || n % 2) throw new Error('每字节需要两个表情，请补全末组。')
  return decodeUtf8(data.subarray(0, n / 2))
}

function groups(value: string) {
  if (!value.trim()) throw new Error('请至少输入一组有效编码。')
  return value.trim().split(/\s+/)
}

function unicode(value: string, decode: boolean) {
  if (!decode)
    return Array.from(
      value,
      (c) => 'U+' + c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0'),
    ).join(' ')
  return groups(value)
    .map((g, i) => {
      const cp = parseInt(g.slice(2), 16)
      if (!/^U\+[a-fA-F0-9]{4,6}$/i.test(g) || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
        throw new Error('第 ' + (i + 1) + ' 组不是有效的 U+ 码点。')
      }
      return String.fromCodePoint(cp)
    })
    .join('')
}

const formats = {
  hex: { radix: 16, width: 2, valid: /^[0-9A-Fa-f]+$/, advice: '每字节两位十六进制，可逐字节加 0x' },
  binary: { radix: 2, width: 8, valid: /^[01]+$/, advice: '每字节需 8 位 0 或 1' },
  octal: { radix: 8, width: 3, valid: /^[0-7]{3}$/, advice: '每组需为 000–377' },
  decimal: { radix: 10, width: 1, valid: /^[0-9]{1,3}$/, advice: '每组需为 0–255' },
}

function numerals(id: keyof typeof formats, value: string, decode: boolean) {
  const { radix, width, valid, advice } = formats[id]
  if (!decode) {
    return Array.from(encodeUtf8(value), (b) => b.toString(radix).toUpperCase().padStart(width, '0')).join(
      ' ',
    )
  }
  const data = new Uint8Array(Math.min(value.length, MAX_BYTES))
  let cursor = 0
  groups(value).forEach((g, i) => {
    const error = '第 ' + (i + 1) + ' 组无效，' + advice + '。'
    const prefixed = id === 'hex' && /^0x/i.test(g)
    if (prefixed && !/^(?:0[xX][a-fA-F0-9]{2})+$/.test(g)) throw new Error(error)
    const digits = prefixed ? g.replace(/0x/gi, '') : g
    if (!valid.test(digits) || digits.length % width !== 0) throw new Error(error)
    const step = id === 'decimal' ? digits.length : width
    for (let j = 0; j < digits.length; j += step) {
      const val = parseInt(digits.slice(j, j + step), radix)
      if (val > 255) throw new Error(error)
      if (cursor >= data.length) throw new Error(sizeError)
      data[cursor++] = val
    }
  })
  return decodeUtf8(data.subarray(0, cursor))
}

const MAX_BYTES = 65_536
const MAX_CODE = 12 * MAX_BYTES + 3 // M1. + two five-dot groups and separators per byte
const sizeError = '原文最多 65,536 个 UTF-8 字节，请分段处理。'

export function convertCodec(
  id: CodecId,
  input: string,
  decode: boolean,
  options: CodecOptions = { extended: false, latin1: false },
): CodecResult {
  if (!input) return { text: '' }
  if (input.length > (decode ? MAX_CODE : MAX_BYTES)) throw new Error(sizeError)
  checkScalars(input)
  if (!decode && encodeUtf8(input).length > MAX_BYTES) throw new Error(sizeError)
  let result: CodecResult
  switch (id) {
    case 'mojibake':
      result = mojibake(input, decode, options.latin1)
      break
    case 'morse':
      result = { text: morse(input, decode, options.extended) }
      break
    case 'emoji':
      result = { text: emojiCodec(input, decode) }
      break
    case 'unicode':
      result = { text: unicode(input, decode) }
      break
    case 'base64':
      result = { text: decode ? decodeUtf8(readBase64(input.replace(/\s/g, ''))) : base64(encodeUtf8(input)) }
      break
    default:
      result = { text: numerals(id, input, decode) }
  }
  if (decode && encodeUtf8(result.text).length > MAX_BYTES) throw new Error(sizeError)
  return result
}
