import { CbzPages } from './cbzPages'
import { PdfPages } from './pdfPages'

/** What kind of book these bytes are, by their first bytes: 'pdf', 'cbz' or null. */
export function sniff(bytes) {
  if (bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) return 'pdf'
  if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return 'cbz'
  return null
}

/**
 * Downloads a book once and opens it with the right page source: pdf.js for PDFs, an
 * unzipper for CBZ comics. Resolves to { pages, count, kind }.
 */
export async function openBook(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`The book couldn't be downloaded (${res.status})`)
  const bytes = new Uint8Array(await res.arrayBuffer())
  const kind = sniff(bytes)
  if (!kind) throw new Error('This file is neither a PDF nor a comic')
  const pages = kind === 'cbz' ? new CbzPages() : new PdfPages()
  try {
    const count = await pages.open(bytes)
    return { pages, count, kind }
  } catch (e) {
    await pages.close()
    throw e
  }
}
