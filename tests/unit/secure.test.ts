import { afterEach, describe, expect, it, vi } from 'vitest'
import { secure as fixture, reject } from '../../qa/vectors.json'
import { canSecure, generatePassword, runSecure, validateSecure } from '../../src/core/secure'

const { text, packet, passphrase } = fixture
const authFailure = '口令不正确或消息已损坏'
function raw(value: string) {
  return Uint8Array.from(atob(value.slice(4).replace(/_/g, '/').replace(/-/g, '+')), (c) => c.charCodeAt(0))
}
function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
function pack(bytes: Uint8Array) {
  return (
    'BB1.' +
    btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('BB1 互通与随机性', () => {
  it('解开公开向量，允许外部空白，验证公开盐与 IV 布局', async () => {
    expect(canSecure()).toBe(true)
    expect(hex(raw(packet).subarray(0, 16))).toBe(fixture.saltHex)
    expect(hex(raw(packet).subarray(16, 28))).toBe(fixture.ivHex)
    await expect(runSecure(' \r\n' + packet + '\t', passphrase, true)).resolves.toBe(text)
  })
  it('每次从系统独立取盐与 IV，密钥不可导出且仅授予当前用途', async () => {
    const derive = vi.spyOn(crypto.subtle, 'deriveKey')
    const a = await runSecure(text, passphrase, false)
    const b = await runSecure(text, passphrase, false)
    expect(a).toMatch(/^BB1\.[A-Za-z0-9_-]+$/)
    expect(raw(a)).toHaveLength(44 + 6)
    expect(raw(a).slice(0, 16)).not.toEqual(raw(b).slice(0, 16))
    expect(raw(a).slice(16, 28)).not.toEqual(raw(b).slice(16, 28))
    expect(derive).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'PBKDF2', hash: 'SHA-256', iterations: fixture.iterations }),
      expect.anything(),
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt'],
    )
    await expect(runSecure(a, passphrase, true)).resolves.toBe(text)
    await expect(runSecure(b, passphrase, true)).resolves.toBe(text)
  })
  it('保留组合形式、BOM、空白、空字节和换行', async () => {
    const original = '\uFEFF  e\u0301\r\n🦈\0 '
    const key = ' ' + passphrase + '  '
    const data = await runSecure(original, key, false)
    await expect(runSecure(data, key, true)).resolves.toBe(original)
    await expect(runSecure(data, passphrase, true)).rejects.toThrow(authFailure)
  })
  it('支持 64 KiB 原文和 1024 字节口令边界', async () => {
    const original = '🦈'.repeat(16_384)
    const key = 'é'.repeat(512)
    const data = await runSecure(original, key, false)
    expect(data).toHaveLength(87_444)
    await expect(runSecure(data, key, true)).resolves.toBe(original)
  })
  it('只生成本地随机口令', () => {
    const a = generatePassword()
    expect(a).toMatch(/^[A-Za-z0-9_-]{24}$/)
    expect(generatePassword()).not.toBe(a)
  })
})

describe('BB1 错误分流', () => {
  it('格式错误、孤立代理、未知版本、超限不启动派生', async () => {
    const derive = vi.spyOn(crypto.subtle, 'deriveKey')
    const malformed = [
      ...reject.filter((r) => r.mode === 'secure').map((r) => r.input),
      '',
      'BB1.',
      packet.slice(0, 40),
      packet + '=',
      packet.replace('BB1', 'BB2'),
      packet.replace('_', '/'),
      packet.slice(0, -1) + 'l',
      'BB1.' + 'A'.repeat(87_441),
    ]
    for (const code of malformed) {
      expect(() => validateSecure(code, passphrase, true)).toThrow()
      await expect(runSecure(code, passphrase, true)).rejects.toThrow()
    }
    for (const input of ['', '\udfff', '🦈'.repeat(16_385), 'x'.repeat(65_537)]) {
      await expect(runSecure(input, passphrase, false)).rejects.toThrow()
    }
    for (const key of ['', '\t \n', '\ud800', 'é'.repeat(513), 'x'.repeat(1025)]) {
      await expect(runSecure(text, key, false)).rejects.toThrow()
    }
    expect(derive).not.toHaveBeenCalled()
  })
  it('错误口令、密文字节改变及有效长度的截断统一报错', async () => {
    await expect(runSecure(packet, passphrase + '!', true)).rejects.toThrow(authFailure)
    const changed = raw(packet)
    changed[28] ^= 1
    await expect(runSecure(pack(changed), passphrase, true)).rejects.toThrow(authFailure)
    await expect(runSecure(pack(raw(packet).subarray(0, -1)), passphrase, true)).rejects.toThrow(authFailure)
  })
  it('拒绝非安全上下文，不使用降级方案', async () => {
    vi.stubGlobal('isSecureContext', false)
    expect(canSecure()).toBe(false)
    expect(generatePassword).toThrow('HTTPS')
    await expect(runSecure(text, passphrase, false)).rejects.toThrow('HTTPS')
  })
})
