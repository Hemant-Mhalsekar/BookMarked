import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

// pdf.js parses the PDF in a web worker, served from our own origin
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const MAX_RENDER_DIM = 2200
const MAX_CACHE_PAGES = 11

/** The pages around `page` worth having ready: page ± buffer, inside the book. */
export function pageWindow(page, total, buffer = 3) {
  if (total <= 0) return []
  const p = Math.max(1, Math.min(total, Math.floor(page)))
  const pages = []
  for (let n = Math.max(1, p - buffer); n <= Math.min(total, p + buffer); n += 1) pages.push(n)
  return pages
}

/**
 * Sizes for StPageFlip: a single tall page, or each half of a two-page spread.
 * The PDF's own shape is respected within sensible limits.
 */
export function pageGeometry({ aspectRatio, singlePage, narrow = false }) {
  const raw = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 0.75
  const aspect = Math.max(0.65, Math.min(1.45, raw))
  if (singlePage) {
    const width = 660
    return { width, height: Math.round(width / aspect), minWidth: 600, maxWidth: 1100, minHeight: 300, maxHeight: 1700 }
  }
  // StPageFlip shows one page when the book is narrower than 2 × minWidth: phones get one page,
  // while a low minimum keeps the two-page spread on short laptop screens
  const minWidth = narrow ? 270 : 150
  return { width: 520, height: Math.round(520 / aspect), minWidth, maxWidth: 900, minHeight: 210, maxHeight: 1300 }
}

/**
 * Opens a PDF once and paints its pages to images on demand, keeping the most recent
 * few (so flipping back and forth is instant without holding the whole book in memory).
 */
export class PdfPages {
  constructor() {
    this.task = null
    this.doc = null
    this.cache = new Map()
    this.inFlight = new Map()
    this.renders = new Set()
  }

  /** Opens the PDF from its bytes (already downloaded by openBook). */
  async open(data) {
    await this.close()
    this.task = pdfjs.getDocument({ data, isEvalSupported: false, verbosity: pdfjs.VerbosityLevel.ERRORS })
    this.doc = await this.task.promise
    return this.doc.numPages
  }

  get pageCount() {
    return this.doc?.numPages ?? 0
  }

  async aspectRatio(pageNumber = 1) {
    if (!this.doc) return 612 / 792
    const page = await this.doc.getPage(Math.max(1, Math.min(this.doc.numPages, pageNumber)))
    try {
      const vp = page.getViewport({ scale: 1 })
      return vp.width > 0 && vp.height > 0 ? vp.width / vp.height : 612 / 792
    } finally {
      page.cleanup()
    }
  }

  /** A JPEG data URL of one page, sized for the layout (single pages and zoom get more pixels). */
  async render(pageNumber, { zoom = 1, singlePage = false } = {}) {
    if (!this.doc) throw new Error('The book is not open')
    if (pageNumber < 1 || pageNumber > this.doc.numPages) throw new Error(`No page ${pageNumber}`)
    const key = `${pageNumber}@${singlePage ? '1p' : '2p'}-${zoom >= 1.4 ? 'hi' : 'std'}`
    const cached = this.cache.get(key)
    if (cached) {
      this.cache.delete(key)
      this.cache.set(key, cached)
      return cached
    }
    if (this.inFlight.has(key)) return this.inFlight.get(key)

    const doc = this.doc
    const job = (async () => {
      const page = await doc.getPage(pageNumber)
      const base = page.getViewport({ scale: 1 })
      const baseWidth = base.width > 0 ? base.width : 612
      const baseHeight = base.height > 0 ? base.height : 792
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const target = singlePage ? (zoom >= 1.4 ? 1240 : 900) : (zoom >= 1.4 ? 840 : 600)
      let scale = (target * dpr) / baseWidth
      const biggest = Math.max(baseWidth * scale, baseHeight * scale)
      if (biggest > MAX_RENDER_DIM) scale *= MAX_RENDER_DIM / biggest

      const viewport = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(viewport.width))
      canvas.height = Math.max(1, Math.floor(viewport.height))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      const task = page.render({ canvasContext: ctx, viewport })
      this.renders.add(task)
      try {
        await task.promise
        const url = canvas.toDataURL('image/jpeg', 0.92)
        if (this.doc === doc) {
          this.cache.set(key, url)
          while (this.cache.size > MAX_CACHE_PAGES) this.cache.delete(this.cache.keys().next().value)
        }
        return url
      } finally {
        this.renders.delete(task)
        page.cleanup()
        canvas.width = 0
        canvas.height = 0
      }
    })()
    this.inFlight.set(key, job)
    try {
      return await job
    } finally {
      this.inFlight.delete(key)
    }
  }

  async close() {
    this.renders.forEach((t) => {
      try {
        t.cancel()
      } catch {
        // already finished
      }
    })
    this.renders.clear()
    this.inFlight.clear()
    this.cache.clear()
    const doc = this.doc
    const task = this.task
    this.doc = null
    this.task = null
    if (doc) await doc.cleanup().catch(() => {})
    if (task) await task.destroy().catch(() => {})
  }
}
