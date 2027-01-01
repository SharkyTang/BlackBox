import { base64, decodeUtf8, encodeUtf8, readBase64 } from '../codecs/bytes'

const VERSION = 'BB1'
const AAD = encodeUtf8(VERSION)
const MAX_BYTES = 65_536
const SALT_SIZE = 16
const HEADER_SIZE = SALT_SIZE + 12
const OVERHEAD = HEADER_SIZE + 16
const MAX_PACKET = 87_444
const FORMAT_ERROR = '密文格式不正确，请粘贴完整的 BB1. 消息。'
const SIZE_ERROR = '密文长度不正确，请检查是否缺失或超过 87,444 个字符。'
const AUTH_ERROR = '口令不正确或消息已损坏'
const RUNTIME_ERROR = '口令加密需要 HTTPS 或 localhost，以及支持 Web Crypto 的浏览器。'

export function canSecure() {
  // Node's test runtime has Web Crypto but no browser context.
  if (
    globalThis.isSecureContext !== true &&
    (typeof self !== 'undefined' || globalThis.isSecureContext === false)
  )
    return false
  const engine = globalThis.crypto?.subtle
  return (
    typeof globalThis.crypto?.getRandomValues === 'function' &&
    typeof engine?.importKey === 'function' &&
    typeof engine?.deriveKey === 'function' &&
    typeof engine?.encrypt === 'function' &&
    typeof engine?.decrypt === 'function'
  )
}

function requireSecure() {
  if (!canSecure()) throw new Error(RUNTIME_ERROR)
}

function base64Url(bytes: Uint8Array) {
  return base64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function generatePassword() {
  requireSecure()
  return base64Url(crypto.getRandomValues(new Uint8Array(18)))
}

function unpack(input: string) {
  const packet = input.trim()
  if (!packet.startsWith('BB1.')) {
    if (/^BB\d+\./.test(packet)) throw new Error('暂不支持这个密文版本，请确认开头为 BB1.。')
    throw new Error(FORMAT_ERROR)
  }
  if (packet.length > MAX_PACKET || packet.length < 64) throw new Error(SIZE_ERROR)
  const encoded = packet.slice(4)
  if (!/^[A-Za-z0-9_-]+$/.test(encoded) || encoded.length % 4 === 1) throw new Error(FORMAT_ERROR)
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (encoded.length % 4)) % 4)
  let bytes: Uint8Array<ArrayBuffer>
  try {
    bytes = readBase64(padded) // Checks canonical padding bits via re-encoding.
  } catch {
    throw new Error(FORMAT_ERROR)
  }
  if (bytes.length <= OVERHEAD || bytes.length > MAX_BYTES + OVERHEAD) throw new Error(SIZE_ERROR)
  return bytes
}

function messageBytes(input: string, decrypt: boolean) {
  if (!input) throw new Error(decrypt ? '请先粘贴密文。' : '请输入要加密的原文。')
  if (decrypt) return unpack(input)
  const error = '原文超过 65,536 个 UTF-8 字节，请分段加密。'
  if (input.length > MAX_BYTES) throw new Error(error)
  const text = encodeUtf8(input)
  if (text.length > MAX_BYTES) throw new Error(error)
  return text
}

function passwordBytes(password: string) {
  const error = '共享口令不能超过 1,024 个 UTF-8 字节。'
  if (password.length > 1024) throw new Error(error)
  if (!password.trim()) throw new Error('请填写共享口令，不能只包含空白。')
  const bytes = encodeUtf8(password)
  if (bytes.length > 1024) throw new Error(error)
  return bytes
}

// Use the same validation path before animation and before expensive work.
export function validateSecure(input: string, password: string, decrypt: boolean) {
  requireSecure()
  messageBytes(input, decrypt).fill(0)
  passwordBytes(password).fill(0)
}

async function derive(password: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>, decrypt: boolean) {
  try {
    const material = await crypto.subtle.importKey('raw', password, 'PBKDF2', false, ['deriveKey'])
    return await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: 600_000, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      [decrypt ? 'decrypt' : 'encrypt'],
    )
  } catch {
    throw new Error('当前环境无法派生密钥，请检查浏览器的 Web Crypto 支持。')
  } finally {
    password.fill(0)
  }
}

export async function runSecure(input: string, password: string, decrypt: boolean): Promise<string> {
  requireSecure()
  const data = messageBytes(input, decrypt)
  try {
    const salt = decrypt ? data.subarray(0, SALT_SIZE) : crypto.getRandomValues(new Uint8Array(SALT_SIZE))
    const iv = decrypt ? data.subarray(SALT_SIZE, HEADER_SIZE) : crypto.getRandomValues(new Uint8Array(12))
    const key = await derive(passwordBytes(password), salt, decrypt)
    const algorithm = { name: 'AES-GCM', iv, additionalData: AAD, tagLength: 128 }
    if (decrypt) {
      try {
        const clear = new Uint8Array(await crypto.subtle.decrypt(algorithm, key, data.subarray(HEADER_SIZE)))
        try {
          return decodeUtf8(clear)
        } finally {
          clear.fill(0)
        }
      } catch {
        // Never expose authentication details or a partial plaintext.
        throw new Error(AUTH_ERROR)
      }
    }
    try {
      // Web Crypto appends the authentication tag to the ciphertext.
      const payload = new Uint8Array(await crypto.subtle.encrypt(algorithm, key, data))
      const packet = new Uint8Array(HEADER_SIZE + payload.length)
      packet.set(salt)
      packet.set(iv, SALT_SIZE)
      packet.set(payload, HEADER_SIZE)
      return VERSION + '.' + base64Url(packet)
    } catch {
      throw new Error('加密未完成，请检查浏览器支持并重试。')
    }
  } finally {
    data.fill(0)
  }
}
