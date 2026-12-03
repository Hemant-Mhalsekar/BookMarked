import { describe, expect, it } from 'vitest'
import { placeText } from './seriesApi'

describe('series', () => {
  it('says where a book sits, using the label staff gave it', () => {
    expect(placeText({ number: 2, total: 5 })).toBe('Book 2 of 5')
    expect(placeText({ number: 2, label: '1.5', total: 5 })).toBe('Book 1.5 of 5')
  })
})
