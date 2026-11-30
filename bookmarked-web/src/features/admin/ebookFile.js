/** E-book uploads (staff): PDFs and CBZ comics. */
export const MAX_MB = 200
export const PDF_ACCEPT = 'application/pdf,.pdf'
export const CBZ_ACCEPT = '.cbz,application/vnd.comicbook+zip,application/x-cbz'
export const ACCEPT = `${PDF_ACCEPT},${CBZ_ACCEPT}`

/** The kind of e-book file a name says it is: 'PDF', 'CBZ' or null. (The server checks the bytes.) */
export function fileKind(name = '') {
  const ext = name.toLowerCase().split('.').pop()
  return ext === 'pdf' ? 'PDF' : ext === 'cbz' ? 'CBZ' : null
}

/** Why a chosen file can't be sent, or null. A sample must be the same kind as the book. */
export function ebookFileProblem(file, bookFormat) {
  const kind = fileKind(file?.name)
  if (!kind) return 'Choose a PDF, or a CBZ comic (a .cbz zip of page images).'
  if (file.size > MAX_MB * 1024 * 1024) return `E-book files can be up to ${MAX_MB} MB.`
  if (bookFormat && kind !== bookFormat) return `The sample must be a ${bookFormat}, like the book.`
  return null
}
