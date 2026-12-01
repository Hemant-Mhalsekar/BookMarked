/**
 * Reads the words on a book's front cover, on the device (Tesseract.js, loaded from our own
 * site only when someone uses it). Covers are designed, not typeset, so this is best effort: the biggest
 * lines (usually the title and the author) become a search, and the reader confirms the book.
 */

const MAX_SIDE = 1600
// words printed on lots of covers that aren't the title or the author
const NOISE = /\b(best ?sell(er|ing)|new york times|sunday times|international|author of|winner|award|shortlisted|longlisted|million copies|now a (major )?(film|movie|series)|a novel|edition|foreword|introduction by|translated by|copyright|isbn)\b/i

/** Draws an image or a video frame onto a canvas, scaled down, in high-contrast grey. */
export function prepareImage(source, { invert = false } = {}) {
  const w = source.videoWidth || source.naturalWidth || source.width
  const h = source.videoHeight || source.naturalHeight || source.height
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const d = img.data
  let lo = 255
  let hi = 0
  for (let i = 0; i < d.length; i += 4) {
    const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])
    d[i] = g
    if (g < lo) lo = g
    if (g > hi) hi = g
  }
  const range = Math.max(1, hi - lo)
  for (let i = 0; i < d.length; i += 4) {
    let g = ((d[i] - lo) * 255) / range
    if (invert) g = 255 - g
    d[i] = d[i + 1] = d[i + 2] = g
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

/** Lines of a Tesseract result, flattened: { text, height, confidence }. */
export function linesOf(data) {
  const out = []
  for (const block of data?.blocks ?? []) {
    for (const para of block.paragraphs ?? []) {
      for (const line of para.lines ?? []) {
        out.push({ text: line.text ?? '', height: (line.bbox?.y1 ?? 0) - (line.bbox?.y0 ?? 0), confidence: line.confidence ?? 0 })
      }
    }
  }
  return out
}

/** Tidies one line: only letters, digits and a little punctuation, no stray single letters. */
export function cleanLine(text) {
  const words = (text ?? '')
    .replace(/[^\p{L}\p{N}'’&:.\- ]+/gu, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((w) => w.length >= 2 || /^[aiAI&]$/.test(w) || /^\d$/.test(w))
  return words.join(' ')
}

/**
 * The search for a cover: the largest confident lines first (the title, then usually the
 * author), skipping blurbs and badges, up to about eight words.
 */
export function coverQuery(lines) {
  const usable = lines
    .map((l) => ({ ...l, text: cleanLine(l.text) }))
    .filter((l) => l.confidence >= 55 && (l.text.match(/\p{L}/gu) ?? []).length >= 3 && !NOISE.test(l.text))
    .sort((a, b) => b.height - a.height)
  const picked = []
  let words = 0
  for (const l of usable) {
    const n = l.text.split(' ').length
    if (picked.length > 0 && (words + n > 8 || picked.length >= 3)) break
    picked.push(l.text)
    words += n
  }
  return picked.join(' ').slice(0, 120).trim()
}

// A tiny module using a SIMD instruction: browsers that accept it get the faster build.
const SIMD_TEST = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])
const READ_TIMEOUT_MS = 90_000

/**
 * Loads Tesseract from our own site (worker, engine and English data; nothing comes from a
 * third-party CDN) and starts a worker.
 */
async function startWorker(onProgress) {
  const simd = typeof WebAssembly !== 'undefined' && WebAssembly.validate(SIMD_TEST)
  const [{ createWorker }, { default: workerPath }, { default: corePath }] = await Promise.all([
    import('tesseract.js'),
    import('tesseract.js/dist/worker.min.js?url'),
    simd
      ? import('tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url')
      : import('tesseract.js-core/tesseract-core-lstm.wasm.js?url'),
  ])
  onProgress?.(0.05)
  let failed
  const broken = new Promise((_, reject) => {
    failed = reject
  })
  const worker = await Promise.race([
    createWorker('eng', 1, {
      workerPath,
      corePath,
      // served by our own site (see tessdata() in vite.config.js)
      langPath: `${window.location.origin}/tessdata`,
      cacheMethod: 'none',
      workerBlobURL: false,
      errorHandler: (e) => failed(e instanceof Error ? e : new Error(String(e))),
      logger: (m) => {
        if (m.status === 'recognizing text') onProgress?.(0.3 + m.progress * 0.7)
        else if (typeof m.progress === 'number') onProgress?.(0.05 + Math.min(1, m.progress) * 0.25)
      },
    }),
    broken,
  ])
  return { worker, broken }
}

/**
 * Reads a cover photo (an <img>, a canvas or a <video> frame). Tries again with the colours
 * inverted when the first pass finds little, as light text on a dark cover reads badly.
 * onProgress(0..1) reports loading and reading. Gives up after 90 seconds.
 */
export async function readCover(source, onProgress) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Reading the cover took too long')), READ_TIMEOUT_MS)
  })
  let started
  const read = (async () => {
    started = await startWorker(onProgress)
    const { worker, broken } = started
    const pass = (canvas) => Promise.race([worker.recognize(canvas, {}, { blocks: true, text: false }), broken])
    const first = await pass(prepareImage(source))
    let query = coverQuery(linesOf(first.data))
    if (query.split(' ').filter(Boolean).length < 2) {
      const second = await pass(prepareImage(source, { invert: true }))
      const again = coverQuery(linesOf(second.data))
      if (again.length > query.length) query = again
    }
    onProgress?.(1)
    return query
  })()
  try {
    return await Promise.race([read, timeout])
  } finally {
    clearTimeout(timer)
    started?.worker.terminate().catch(() => {})
    // a worker still loading when we gave up is stopped once it's ready
    read.catch(() => {}).finally(() => started?.worker.terminate().catch(() => {}))
  }
}
