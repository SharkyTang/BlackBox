import { binaryString, decodeUtf8, encodeUtf8 } from './bytes'

const unsupported = '此浏览器不支持 GBK，请切换到 HEX。'
const loss = '当前字符集无法无损往返，请改用 HEX。'
let reverseGbk: Map<string, number> | undefined

function gbkReader() {
  try {
    return new TextDecoder('gbk', { fatal: true, ignoreBOM: true })
  } catch {
    throw new Error(unsupported)
  }
}

// Build a local reverse index from the browser's WHATWG GBK table. Only the
// one- and two-byte repertoire is valid here, never GB18030 four-byte sequences.
function gbkIndex() {
  if (reverseGbk) return reverseGbk
  const decoder = gbkReader()
  const index = new Map<string, number>()
  for (let i = 0; i < 128; i++) index.set(String.fromCharCode(i), i)
  index.set('€', 0x80)
  const row = new Uint8Array(190 * 2)
  for (let lead = 0x81; lead <= 0xfe; lead++) {
    for (let i = 0; i < 190; i++) {
      row[i * 2] = lead
      row[i * 2 + 1] = i < 63 ? i + 0x40 : i + 0x41
    }
    // Some older engines reject otherwise valid unassigned code points.
    let values: string[]
    try {
      values = Array.from(decoder.decode(row))
    } catch {
      values = Array.from({ length: 190 }, (_, i) => {
        try {
          return decoder.decode(row.subarray(i * 2, i * 2 + 2))
        } catch {
          return ''
        }
      })
    }
    values.forEach((c, i) => {
      if (c && c !== '\uFFFD' && !index.has(c)) index.set(c, lead * 256 + row[i * 2 + 1])
    })
  }
  reverseGbk = index
  return index
}

function legacyBytes(value: string, latin1: boolean) {
  const index = latin1 ? null : gbkIndex()
  const bytes = new Uint8Array(value.length * (latin1 ? 1 : 2))
  let at = 0
  let position = 0
  for (const c of value) {
    position++
    const code = index ? index.get(c) : c.codePointAt(0)
    if (code === undefined || (latin1 && code > 255)) {
      throw new Error('第 ' + position + ' 个字符无法表示，请改用 HEX。')
    }
    if (code > 255) bytes[at++] = code >> 8
    bytes[at++] = code & 255
  }
  return bytes.subarray(0, at)
}

function readLegacy(data: Uint8Array, latin1: boolean) {
  if (latin1) return binaryString(data) // TextDecoder('latin1') actually selects Windows-1252.
  for (let i = 0; i < data.length; i++) {
    if (data[i] <= 0x80) continue
    const lead = data[i]
    const trail = data[++i]
    if (lead > 0xfe || i === data.length || trail < 0x40 || trail === 0x7f || trail > 0xfe) {
      throw new Error('从第 ' + i + ' 个字节起不符合 GBK，请改用 HEX。')
    }
  }
  const decoder = gbkReader()
  try {
    return decoder.decode(data)
  } catch {
    throw new Error(loss)
  }
}

export function mojibake(value: string, decode: boolean, latin1: boolean) {
  let text: string
  if (decode) {
    const data = legacyBytes(value, latin1)
    if (readLegacy(data, latin1) !== value) throw new Error(loss)
    try {
      text = decodeUtf8(data)
    } catch {
      throw new Error('乱码无法完整还原为 UTF-8，请核对字符集或改用 HEX。')
    }
  } else {
    const data = encodeUtf8(value)
    text = readLegacy(data, latin1)
    const check = legacyBytes(text, latin1)
    if (check.length !== data.length || check.some((b, i) => b !== data[i])) throw new Error(loss)
  }
  const controls = /[\x00-\x1F\x7F-\x9F]/
  const warning =
    controls.test(value) || controls.test(text)
      ? '含控制字符，复制时可能丢失或换行，建议改用 HEX。'
      : undefined
  return { text, warning }
}
