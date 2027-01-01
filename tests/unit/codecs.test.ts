import { describe, expect, it } from 'vitest'
import fixture from '../../qa/vectors.json'
import { codecModes, convertCodec, countText, type CodecId } from '../../src/core/codecs'

const modes = ['hex', 'binary', 'octal', 'decimal', 'base64', 'unicode', 'emoji'] as const
const extra = { extended: true, latin1: true }

describe('公开 UTF-8 测试向量', () => {
  for (const [index, row] of fixture.utf8.entries()) {
    it('样本 ' + (index + 1) + ' 的 UTF-8 字节数', () => {
      expect(countText(row.text).bytes).toBe(row.bytes)
    })
    for (const mode of modes) {
      it('样本 ' + (index + 1) + ' 的 ' + mode + ' 双向转换', () => {
        expect(convertCodec(mode, row.text, false).text).toBe(row[mode])
        expect(convertCodec(mode, row[mode], true).text).toBe(row.text)
      })
    }
    it('样本 ' + (index + 1) + ' 的扩展摩斯与 ISO-8859-1 往返', () => {
      for (const id of ['morse', 'mojibake'] as const) {
        const out = convertCodec(id, row.text, false, extra).text
        expect(convertCodec(id, out, true, extra).text).toBe(row.text)
      }
    })
  }
  it('EM1 固定字典', () => {
    for (let i = 0; i < 16; i++) {
      expect(convertCodec('emoji', String.fromCharCode(0x40 + i), false).text).toBe(
        'EM1.' + fixture.emoji_v1[4] + fixture.emoji_v1[i],
      )
    }
  })
  for (const [id, items] of [
    ['morse', fixture.morse],
    ['mojibake', fixture.mojibake],
  ] as const) {
    for (const { text, code } of items) {
      it(id + ' 公共样本 ' + text, () => {
        expect(convertCodec(id, text, false).text).toBe(code)
        expect(convertCodec(id, code, true).text).toBe(text)
      })
    }
  }
  for (const { mode, input } of fixture.reject) {
    if (!codecModes.some((item) => item.id === mode)) continue
    it('拒绝 ' + mode + ' 反例 ' + input, () => {
      expect(() => convertCodec(mode as CodecId, input, true)).toThrow()
    })
  }
})

describe('字符、格式和容量边界', () => {
  it('按字素簇计数并识别纯汉字', () => {
    expect(countText('A🦈中')).toEqual({ bytes: 8, chars: 3, han: false })
    expect(countText('晚安')).toEqual({ bytes: 6, chars: 2, han: true })
    for (const s of ['👩‍👩‍👧‍👦', 'e\u0301', '\r\n', '🇬🇧', '👍🏽']) expect(countText(s).chars).toBe(1)
  })
  it('所有方式支持空输入，拒绝孤立代理项，示例均可复验', () => {
    expect(codecModes).toHaveLength(9)
    for (const { id, example } of codecModes) {
      for (const decode of [true, false]) {
        expect(convertCodec(id, '', decode).text).toBe('')
        expect(() => convertCodec(id, '\ud800', decode)).toThrow('Unicode')
      }
      expect(convertCodec(id, convertCodec(id, example, false).text, true).text).toBe(example)
    }
  })
  it('十六进制、二进制连续输入与合法分组', () => {
    for (const s of ['0x41 0X42', '0x410x42', '41 42', '4142'])
      expect(convertCodec('hex', s, true).text).toBe('AB')
    expect(convertCodec('binary', '0100000101000010', true).text).toBe('AB')
    expect(convertCodec('octal', '000 001 010', true).text).toBe('\x00\x01\x08')
    expect(convertCodec('decimal', '0 1 10', true).text).toBe('\x00\x01\n')
    expect(() => convertCodec('hex', '41 0x4142', true)).toThrow('第 2 组')
    expect(() => convertCodec('binary', '01 000001', true)).toThrow('第 1 组')
    expect(() => convertCodec('octal', '01', true)).toThrow('第 1 组')
    expect(() => convertCodec('unicode', 'U+041', true)).toThrow('第 1 组')
  })
  it('Base64 允许折行，拒绝错误补位和非规范末位', () => {
    expect(convertCodec('base64', ' Zg\n== ', true).text).toBe('f')
    for (const s of ['Zg', 'Zg===', 'Zh==', '=', '_-==', '////', '  ']) {
      expect(() => convertCodec('base64', s, true)).toThrow()
    }
  })
  it('标准摩斯仅归一指定字符，扩展校验版本和分组', () => {
    const value = convertCodec('morse', '\n Go  \t9@?!'.slice(0, -1), false).text
    expect(convertCodec('morse', value, true).text).toBe('GO 9@?')
    expect(() => convertCodec('morse', 'a中', false)).toThrow('第 2 个')
    expect(convertCodec('morse', 'A', false, extra).text).toBe('M1.....- .----')
    for (const s of ['M1.', 'M2.....- .----', 'M1...-..', 'M1.--. --.', 'M1.----. ----.']) {
      expect(() => convertCodec('morse', s, true, extra)).toThrow()
    }
  })
  it('GBK 与 ISO-8859-1 遇不完整或控制字节给出明确反馈', () => {
    expect(() => convertCodec('mojibake', '中', false)).toThrow('HEX')
    expect(() => convertCodec('mojibake', '🦈', true)).toThrow('HEX')
    expect(() => convertCodec('mojibake', '€', true, extra)).toThrow('HEX')
    const encoded = convertCodec('mojibake', '\u0080', false, extra)
    expect(encoded.text).toBe('\xC2\x80')
    expect(encoded.warning).toContain('控制字符')
  })
  it('以 UTF-8 字节计量边界，原文或解码超出上限时明确拒绝', () => {
    const data = '🦈'.repeat(16_384)
    expect(convertCodec('hex', convertCodec('hex', data, false).text, true).text).toBe(data)
    expect(() => convertCodec('hex', data + 'A', false)).toThrow('65,536')
    expect(() => convertCodec('hex', '41'.repeat(65_537), true)).toThrow('65,536')
  })
})
