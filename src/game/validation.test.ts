import { describe, expect, it } from 'vitest'
import { isValidPin, normalizeAnswer, validateNickname, validateStatements } from './validation'

describe('isValidPin', () => {
  it('accepts 6 characters from the unambiguous alphabet', () => {
    expect(isValidPin('ABC234')).toBe(true)
    expect(isValidPin('ZZZZZZ')).toBe(true)
    expect(isValidPin('HJKMNP')).toBe(true)
  })

  it('rejects ambiguous characters O, 0, I and 1', () => {
    for (const pin of ['ABCDE0', 'ABCDEO', 'ABCDEI', 'ABCDE1']) {
      expect(isValidPin(pin)).toBe(false)
    }
  })

  it('rejects wrong length and lower case', () => {
    expect(isValidPin('ABC23')).toBe(false)
    expect(isValidPin('ABC2345')).toBe(false)
    expect(isValidPin('abc234')).toBe(false)
  })
})

describe('validateNickname', () => {
  const ok = (raw: string) => {
    const r = validateNickname(raw)
    if (!r.ok) throw new Error(`expected "${raw}" to be accepted: ${r.error}`)
    return r.value
  }

  it('accepts names in any script', () => {
    expect(ok('Zoë Müller')).toBe('Zoë Müller')
    expect(ok('अनन्या')).toBe('अनन्या')
    expect(ok('李华')).toBe('李华')
  })

  it('collapses whitespace and strips control characters', () => {
    expect(ok('  Ben   Lee \u0007 ')).toBe('Ben Lee')
  })

  it('rejects markup-like symbols', () => {
    expect(validateNickname('<script>').ok).toBe(false)
    expect(validateNickname('me@home').ok).toBe(false)
  })

  it('enforces 2–20 characters', () => {
    expect(validateNickname('A').ok).toBe(false)
    expect(validateNickname('x'.repeat(21)).ok).toBe(false)
    expect(validateNickname('x'.repeat(20)).ok).toBe(true)
  })

  it('needs at least one letter or digit', () => {
    expect(validateNickname('!!!').ok).toBe(false)
  })

  it('blocks profanity even when disguised with case and separators', () => {
    expect(validateNickname('xFuCkx').ok).toBe(false)
    expect(validateNickname('s.h.i.t').ok).toBe(false)
  })
})

describe('validateStatements', () => {
  it('accepts three different statements', () => {
    expect(validateStatements(['I play the sitar', 'I have been to Peru', 'I hate chocolate'])).toBeNull()
  })

  it('requires exactly three', () => {
    expect(validateStatements(['one', 'two'])).not.toBeNull()
  })

  it('rejects short, long and duplicate statements', () => {
    expect(validateStatements(['ab', 'I can juggle', 'I own a boat'])).not.toBeNull()
    expect(validateStatements(['x'.repeat(161), 'I can juggle', 'I own a boat'])).not.toBeNull()
    expect(validateStatements(['I can juggle', 'i can juggle', 'I own a boat'])).not.toBeNull()
  })
})

describe('normalizeAnswer', () => {
  it('ignores case, punctuation and leading articles', () => {
    expect(normalizeAnswer('The Lion King!')).toBe('lion king')
    expect(normalizeAnswer('  A   piece of cake ')).toBe('piece of cake')
    expect(normalizeAnswer('An apple')).toBe('apple')
    expect(normalizeAnswer('Spider-Man')).toBe('spider man')
  })
})
