import { describe, expect, it } from 'vitest'
import { isbnFromBarcode, looksLikeIsbn, toIsbn13 } from './isbn'

describe('toIsbn13', () => {
  it('normalises ISBN-10 and ISBN-13 with hyphens', () => {
    expect(toIsbn13('0-306-40615-2')).toBe('9780306406157')
    expect(toIsbn13('978-0-306-40615-7')).toBe('9780306406157')
    expect(toIsbn13('080442957X')).toBe('9780804429573')
  })
  it('rejects bad checksums', () => {
    expect(toIsbn13('9780306406158')).toBeNull()
    expect(toIsbn13('0306406153')).toBeNull()
    expect(toIsbn13('hello')).toBeNull()
  })
})

describe('isbnFromBarcode', () => {
  it('accepts book EAN-13s only', () => {
    expect(isbnFromBarcode('9780306406157')).toBe('9780306406157')
    expect(isbnFromBarcode('5901234123457')).toBeNull() // a valid EAN-13 but not a book
    expect(isbnFromBarcode('9780306406158')).toBeNull()
  })
})

describe('looksLikeIsbn', () => {
  it('spots ISBN-shaped input', () => {
    expect(looksLikeIsbn('978-0-306-40615-7')).toBe(true)
    expect(looksLikeIsbn('080442957X')).toBe(true)
    expect(looksLikeIsbn('dune')).toBe(false)
  })
})
