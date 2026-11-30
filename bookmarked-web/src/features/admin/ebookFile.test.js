import { ebookFileProblem, fileKind } from './ebookFile'

describe('e-book uploads', () => {
  it('knows PDFs and CBZ comics by name', () => {
    expect(fileKind('Book.PDF')).toBe('PDF')
    expect(fileKind('saga-vol1.cbz')).toBe('CBZ')
    expect(fileKind('notes.txt')).toBeNull()
    expect(fileKind('')).toBeNull()
  })
  it('explains what can be sent', () => {
    expect(ebookFileProblem({ name: 'a.cbz', size: 10 })).toBeNull()
    expect(ebookFileProblem({ name: 'a.zip', size: 10 })).toMatch(/PDF, or a CBZ/)
    expect(ebookFileProblem({ name: 'a.pdf', size: 101 * 1024 * 1024 })).toMatch(/up to 100 MB/)
    expect(ebookFileProblem({ name: 'a.pdf', size: 10 }, 'CBZ')).toMatch(/sample must be a CBZ/)
  })
})
