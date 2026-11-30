import { unzip } from 'fflate'

const IMAGE = /\.(jpe?g|png|webp|gif)$/i
const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }

/** "page2" before "page10", case-insensitive: the order comic readers use. */
const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** The page images in a CBZ, in reading order (folders and hidden or macOS files skipped). */
export function comicPageNames(names) {
  return names
    .filter((n) => !n.endsWith('/') && !n.startsWith('__MACOSX/') && !n.split('/').pop().startsWith('.') && IMAGE.test(n))
    .sort(natural.compare)
}

function unzipAsync(bytes) {
  return new Promise((resolve, reject) => {
    unzip(bytes, { filter: (f) => comicPageNames([f.name]).length === 1 }, (err, files) => (err ? reject(err) : resolve(files)))
  })
}

/**
 * A CBZ comic (a zip of page images) as pages for the flip-book: the same interface as
 * PdfPages. Pages are handed to the browser as object URLs, made on first use and
 * released when the book closes.
 */
export class CbzPages {
  constructor() {
    this.files = null
    this.names = []
    this.urls = new Map()
  }

  async open(bytes) {
    await this.close()
    this.files = await unzipAsync(bytes)
    this.names = comicPageNames(Object.keys(this.files))
    if (this.names.length === 0) throw new Error('This comic has no pages')
    return this.names.length
  }

  get pageCount() {
    return this.names.length
  }

  async aspectRatio(pageNumber = 1) {
    const url = await this.render(Math.max(1, Math.min(this.names.length, pageNumber)))
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 0.66)
      img.onerror = () => resolve(0.66)
      img.src = url
    })
  }

  // zoom and layout don't matter: the image is already the page
  async render(pageNumber) {
    if (!this.files) throw new Error('The comic is not open')
    const name = this.names[pageNumber - 1]
    if (!name) throw new Error(`No page ${pageNumber}`)
    if (!this.urls.has(name)) {
      const ext = name.split('.').pop().toLowerCase()
      this.urls.set(name, URL.createObjectURL(new Blob([this.files[name]], { type: TYPES[ext] ?? 'image/jpeg' })))
    }
    return this.urls.get(name)
  }

  async close() {
    this.urls.forEach((url) => URL.revokeObjectURL(url))
    this.urls.clear()
    this.files = null
    this.names = []
  }
}
