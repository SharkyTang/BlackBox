import { describe, expect, it } from 'vitest'
import { classicModes, convertClassic, defaultClassic } from '../../src/core/classic/engine'
import type { ClassicId, ClassicOptions } from '../../src/core/classic/engine'
import vectors from '../../qa/vectors.json'

function run(mode: ClassicId, text: string, overrides: Partial<ClassicOptions> = {}, decode = false) {
  return convertClassic(mode, text, decode, { ...defaultClassic, ...overrides })
}
describe('Classic public fixtures', () => {
  for (const fixture of vectors.classic) {
    const mode = fixture.mode as ClassicId
    const { mode: _, text, code, end, plugboard, ...args } = fixture
    const options = { ...args, plugboard: (plugboard ?? []).join(' ') }
    it(mode + ' works both ways', () => {
      const encoded = run(mode, text, options)
      expect(encoded.text).toBe(code)
      expect(run(mode, code, options, true).text).toBe(text)
      if (end) expect(encoded.end).toBe(end)
      expect(encoded.steps.length).toBe(encoded.total)
    })
  }
  for (const fixture of vectors.reject.filter((v) => v.mode === 'bacon26')) {
    it('rejects invalid Bacon groups', () => expect(() => run('bacon26', fixture.input, {}, true)).toThrow())
  }
  it('leaves empty inputs empty', () => {
    for (const { id } of classicModes) {
      for (const decode of [false, true]) expect(run(id, '', {}, decode).text).toBe('')
    }
  })
  it('rejects overflows and malformed text', () => {
    for (const { id } of classicModes) {
      expect(() => run(id, 'a'.repeat(65537))).toThrow(/过长/)
      expect(() => run(id, '\ud800')).toThrow(/Unicode/)
    }
  })
})

describe('Substitutions and groups', () => {
  it('checks integer bounds and reports unmodified text', () => {
    for (const shift of [-1, 0.5, 26, NaN]) expect(() => run('caesar', '', { shift })).toThrow()
    expect(run('caesar', 'Zz', { shift: 0 }).warning).toBeTruthy()
    expect(run('caesar', 'Zz', { shift: 25 }).text).toBe('Yy')
    for (const id of ['caesar', 'vigenere', 'atbash'] as const) {
      expect(run(id, '你好👋').warning).toContain('未转换')
      const text = '𝄞 A🦈中 abc! zZ\r\n👩‍👩‍👧‍👦'
      const encoded = run(id, text)
      expect(encoded.warning).toContain('原样')
      expect(run(id, encoded.text, {}, true).text).toEqual(text)
    }
  })
  it('does not consume key letters for non-Latin symbols', () => {
    for (const key of ['', '00', 'AB ', 'ß']) expect(() => run('vigenere', 'A', { key })).toThrow()
    const result = run('vigenere', 'a😄AA', { key: 'Bc' })
    expect(result.text).toBe('b😄CB')
    expect(result.steps.map((s) => s.key)).toEqual(['B', undefined, 'C', 'B'])
  })
  it('normalizes Bacon case and word gaps explicitly, never accepts a malformed group', () => {
    const encoded = run('bacon26', ' aa\t  z ')
    expect(encoded.text).toBe('AAAAA AAAAA / BBAAB')
    expect(run('bacon26', encoded.text, {}, true).text).toBe('AA Z')
    for (const text of ['BB', 'AAAAAA', 'AAAAZ', 'BBABA', 'AAAAA//AAAAA', 'AAAAA/']) {
      expect(() => run('bacon26', text, {}, true)).toThrow()
    }
    for (const text of ['é', 'ß', '晚', 'A*']) expect(() => run('bacon26', text)).toThrow()
  })
  it('caps just the replay, including at the exact largest valid Bacon payload', () => {
    const text = 'Z'.repeat(65536)
    const result = run('bacon26', text)
    expect(result.steps.length).toBe(96)
    expect(result.total).toBe(text.length)
    expect(run('bacon26', result.text, {}, true).text).toBe(text)
  })
})

describe('Rail fences', () => {
  it('uses whole grapheme clusters including family emoji and preserves spaces', () => {
    const family = '👩‍👩‍👧‍👦'
    const text = 'A' + family + 'é !'
    expect(run('rail-fence', text, { rails: 2 }).text).toEqual('Aé!' + family + ' ')
    for (const rails of [2, 3, 32]) {
      const result = run('rail-fence', text, { rails })
      expect(run('rail-fence', result.text, { rails }, true).text).toBe(text)
    }
  })
  it('detects merged flags, warns on short texts and rejects invalid rail counts', () => {
    expect(() => run('rail-fence', '🇨x🇳', { rails: 2 })).toThrow(/字素/)
    expect(run('rail-fence', 'ab', { rails: 3 }).warning).toBeTruthy()
    for (const rails of [1, 33, 4.5]) expect(() => run('rail-fence', 'abc', { rails })).toThrow()
  })
})

describe('Enigma teaching machine', () => {
  it('steps before routing, including the middle double step, replay always starts afresh', () => {
    for (const rings of ['AAA', 'MLU']) {
      const settings = { start: 'ADU', rings }
      const abc = run('enigma', 'ABC', settings)
      expect(abc.steps.map((s) => s.windows)).toEqual(['ADV', 'AEW', 'BFX'])
      expect(run('enigma', 'A', settings).text).toEqual(abc.text[0])
      expect(run('enigma', 'ABC', settings)).toEqual(abc)
      expect(run('enigma', abc.text, settings, true).text).toBe('ABC')
    }
  })
  it('matches the BBB ring example from https://en.wikipedia.org/wiki/Enigma_rotor_details#Ring_setting', () => {
    expect(run('enigma', 'AAAAA', { rings: 'BBB' }).text).toBe('EWTYX')
  })
  it('maps from the plugboard through all wheels, reflector and back', () => {
    const settings = {
      start: 'phq',
      rings: 'egx',
      reflector: 'C',
      rotors: ['V', 'IV', 'I'],
      plugboard: 'AB CD EF GH IJ KL MN OP QR ST',
    }
    const encoded = run('enigma', 'Aa B', settings)
    expect(encoded.steps[0].path?.slice(0, 2)).toBe('AB')
    expect(encoded.steps[0].path?.length).toBe(10)
    expect(encoded.steps[0].path?.slice(-1)).toBe(encoded.text[0])
    expect(encoded.steps[2].windows).toBe(encoded.steps[1].windows)
    expect(run('enigma', encoded.text, settings, true).text).toBe('AA B')
    expect(run('enigma', 'a'.repeat(1024), settings).text.length).toBe(1024)
  })
  it('rejects bad wheel selections, bad patch cords and unsupported symbols', () => {
    for (const params of [
      { start: 'AA' },
      { rings: 'B-B' },
      { reflector: 'A' },
      { rotors: ['I', 'II', 'I'] },
      { rotors: ['I', 'II', 'VI'] },
      { rotors: ['I', 'II'] },
      { plugboard: 'aa' },
      { plugboard: 'Aa' },
      { plugboard: 'ab ac' },
      { plugboard: 'abC' },
      { plugboard: 'AB CD EF GH IJ KL MN OP QR ST UV' },
    ])
      expect(() => run('enigma', 'A', params)).toThrow()
    for (const text of ['A1', 'a\nb', '👋', 'ß', '中']) expect(() => run('enigma', text)).toThrow()
  })
})
