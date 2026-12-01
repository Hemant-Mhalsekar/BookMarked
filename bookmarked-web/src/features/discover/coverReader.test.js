import { describe, expect, it } from 'vitest'
import { cleanLine, coverQuery, linesOf } from './coverReader'

const line = (text, height, confidence = 90) => ({ text, height, confidence })

describe('reading a cover', () => {
  it('searches the biggest confident lines: title, then author', () => {
    expect(coverQuery([
      line('The international bestseller', 30),
      line('YUVAL NOAH HARARI', 60),
      line('Sapiens', 140),
      line('A Brief History of Humankind', 40),
      line('~~ ## ;;', 200, 30),
    ])).toBe('Sapiens YUVAL NOAH HARARI')
  })

  it('stops at about eight words and skips badges and blurbs', () => {
    const q = coverQuery([
      line('Atomic Habits', 120),
      line('James Clear', 70),
      line('An easy & proven way to build good habits & break bad ones', 35),
      line('Over 15 million copies sold', 80),
    ])
    expect(q).toBe('Atomic Habits James Clear')
  })

  it('gives nothing when it could not read anything useful', () => {
    expect(coverQuery([line('|| ~ ;', 100), line('Sapiens', 100, 20)])).toBe('')
  })

  it('tidies stray marks but keeps real words', () => {
    expect(cleanLine('“Never | Let Me Go” ~')).toBe('Never Let Me Go')
    expect(cleanLine('I, Robot')).toBe('I Robot')
  })

  it('flattens Tesseract blocks into lines with their height', () => {
    const data = { blocks: [{ paragraphs: [{ lines: [{ text: 'Dune\n', confidence: 91, bbox: { y0: 10, y1: 90 } }] }] }] }
    expect(linesOf(data)).toEqual([{ text: 'Dune\n', height: 80, confidence: 91 }])
    expect(linesOf({ blocks: null })).toEqual([])
  })
})
