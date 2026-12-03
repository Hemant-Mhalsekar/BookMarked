import { describe, expect, it } from 'vitest'
import { checkManual, manualBody, splitAuthors } from './collectionApi'

describe('typing in a book', () => {
  it('splits authors on commas, "and" and "&", once each', () => {
    expect(splitAuthors('Terry Pratchett and Neil Gaiman')).toEqual(['Terry Pratchett', 'Neil Gaiman'])
    expect(splitAuthors(' A. Rao, B. Iyer & a. rao ')).toEqual(['A. Rao', 'B. Iyer'])
    expect(splitAuthors('Sandra Anderson')).toEqual(['Sandra Anderson'])
    expect(splitAuthors('')).toEqual([])
  })

  it('sends numbers as numbers and empty fields as nothing', () => {
    expect(manualBody({ title: ' Zine No. 4 ', subtitle: '', authors: '', year: '2019', publisher: ' ', pages: '' }))
      .toEqual({ title: 'Zine No. 4', subtitle: null, authors: [], year: 2019, publisher: null, pages: null })
  })

  it('needs a title and sensible numbers', () => {
    expect(checkManual({ title: ' ', year: '', pages: '' })).toEqual({ title: 'Enter the title.' })
    expect(checkManual({ title: 'X', year: '98', pages: '0' })).toEqual({ year: 'A year such as 1998.', pages: 'A number of pages.' })
    expect(checkManual({ title: 'X', year: '1998', pages: '320' })).toEqual({})
  })
})
