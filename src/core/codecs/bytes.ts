// Stateless byte primitives. No replacement decoding, normalization or BOM removal.
const utf8 = new TextEncoder()
const utf8Reader = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

export function checkScalars(value: string) {
  if (/[\uD800-\uDFFF]/u.test(value)) {
    throw new Error('含不完整的 Unicode 字符，请重新输入或粘贴。')
  }
}

export function encodeUtf8(value: string) {
  checkScalars(value)
  return utf8.encode(value)
}

export function decodeUtf8(bytes: Uint8Array) {
  try {
    return utf8Reader.decode(bytes)
  } catch {
    throw new Error('字节不是完整的 UTF-8，请核对编码方式与分组。')
  }
}

export function binaryString(bytes: Uint8Array) {
  let value = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    value += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return value
}

export function base64(bytes: Uint8Array) {
  return btoa(binaryString(bytes))
}

export function readBase64(value: string) {
  const error = 'Base64 字符或补位不正确，请核对末尾的 =。'
  if (!value || value.length % 4 !== 0 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(value)) {
    throw new Error(error)
  }
  const data = atob(value)
  if (btoa(data) !== value) throw new Error(error)
  return Uint8Array.from(data, (c) => c.charCodeAt(0))
}
