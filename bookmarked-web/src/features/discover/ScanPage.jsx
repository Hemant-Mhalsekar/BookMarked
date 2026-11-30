import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import BookCover from '../../components/BookCover'
import BookmarkButton from '../../components/BookmarkButton'
import { Alert, Spinner } from '../../components/ui'
import { parseApiError } from '../../utils/errors'
import { formatPrice } from '../../utils/format'
import { isbnFromBarcode, toIsbn13 } from '../../utils/isbn'
import AddToLibrary from './AddToLibrary'
import { cameraProblem, createBookBarcodeDetector } from './barcodeScanner'
import { useLazyIsbnLookupQuery } from './discoverApi'
import { rememberDiscovery } from './recentDiscoveries'

const canUseCamera = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

/** /discover/scan — point the camera at a book's barcode (or type the ISBN) to identify it. */
export default function ScanPage() {
  const [params] = useSearchParams()
  const [camera, setCamera] = useState('off') // off | starting | on
  const [problem, setProblem] = useState(canUseCamera() ? null : cameraProblem({ name: 'NotFoundError' }))
  const [hint, setHint] = useState(null)
  const [manual, setManual] = useState('')
  const [manualError, setManualError] = useState(null)
  const [lookup, result] = useLazyIsbnLookupQuery()
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const timerRef = useRef(null)

  const stop = useCallback(() => {
    clearInterval(timerRef.current)
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setCamera('off')
  }, [])

  useEffect(() => stop, [stop])

  useEffect(() => {
    const b = result.data?.storeBook?.book ?? result.data?.external?.book
    if (!b) return
    rememberDiscovery(result.data.storeBook
      ? { title: b.title, authors: b.authors, coverUrl: b.coverImageUrl, isbn13: result.data.isbn13 }
      : b)
  }, [result.data])

  const find = (isbn13) => {
    setHint(null)
    lookup(isbn13, true)
  }

  const start = async () => {
    setProblem(null)
    setHint(null)
    setCamera('starting')
    try {
      const [stream, detector] = await Promise.all([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }),
        createBookBarcodeDetector(),
      ])
      streamRef.current = stream
      const video = videoRef.current
      video.srcObject = stream
      await video.play()
      setCamera('on')
      let busy = false
      timerRef.current = setInterval(async () => {
        if (busy || video.readyState < 2) return
        busy = true
        try {
          const codes = await detector.detect(video)
          for (const c of codes) {
            const isbn = isbnFromBarcode(c.rawValue)
            if (isbn) {
              stop()
              find(isbn)
              return
            }
            setHint("That barcode isn't a book ISBN. Book barcodes start with 978 or 979, usually on the back cover.")
          }
        } catch {
          // a frame that couldn't be read; keep trying
        } finally {
          busy = false
        }
      }, 300)
    } catch (e) {
      stop()
      setProblem(cameraProblem(e))
    }
  }

  const submitManual = (e) => {
    e.preventDefault()
    const isbn = toIsbn13(manual)
    if (!isbn) {
      setManualError('That isn’t a valid ISBN. Check the 10 or 13 digits (an ISBN-10 may end in X).')
      return
    }
    setManualError(null)
    find(isbn)
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-12">
      <Link to="/discover" className="link text-[13px]">← Discover</Link>
      <h1 className="mt-3 font-serif text-4xl font-medium tracking-tight">Scan a book</h1>
      <p className="mt-2 text-[15px] text-muted">
        Point your camera at the barcode on the back cover. Nothing is recorded or uploaded; the barcode is read on your device.
      </p>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section aria-label="Camera" className="flex flex-col gap-3">
          <div className="relative aspect-[4/3] overflow-hidden border border-line bg-ink">
            <video ref={videoRef} muted playsInline aria-label="Camera preview"
                   className={`h-full w-full object-cover ${camera === 'on' ? '' : 'invisible'}`} />
            {camera === 'on' && (
              <div className="pointer-events-none absolute inset-x-8 top-1/2 h-20 -translate-y-1/2 border-2 border-mustard" aria-hidden="true" />
            )}
            {camera !== 'on' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-paper">
                {camera === 'starting' ? <><Spinner /> <span className="text-sm">Starting the camera…</span></> : (
                  <>
                    <span className="font-mono text-3xl tracking-[0.3em]" aria-hidden="true">|||||||</span>
                    <button type="button" onClick={start} disabled={!canUseCamera()}
                            className="bg-mustard px-4 py-2 text-sm font-medium text-mustard-ink hover:bg-mustard/80 disabled:opacity-50">
                      {problem ? 'Try the camera again' : 'Start camera'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
          {camera === 'on' && (
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-muted" aria-live="polite">Looking for a barcode…</span>
              <button type="button" onClick={stop} className="link">Stop camera</button>
            </div>
          )}
          {hint && <Alert type="warning">{hint}</Alert>}
          {problem && <Alert type="error">{problem.text}</Alert>}
        </section>

        <section aria-labelledby="manual-isbn">
          <h2 id="manual-isbn" className="font-serif text-xl font-medium">Or type the ISBN</h2>
          <form onSubmit={submitManual} className="mt-3 flex gap-2">
            <label htmlFor="isbn-input" className="sr-only">ISBN</label>
            <input id="isbn-input" value={manual} onChange={(e) => setManual(e.target.value)} inputMode="numeric"
                   autoFocus={params.get('mode') === 'isbn'} maxLength={20} placeholder="978…"
                   aria-invalid={!!manualError} aria-describedby={manualError ? 'isbn-error' : undefined}
                   className={`input flex-1 font-mono ${manualError ? 'input-error' : ''}`} />
            <button type="submit" className="btn-primary">Find</button>
          </form>
          {manualError && <p id="isbn-error" className="mt-1 text-xs text-coral-deep">{manualError}</p>}
          <p className="mt-2 text-xs text-muted">ISBN-10 or ISBN-13, with or without dashes.</p>
        </section>
      </div>

      <div className="mt-10" aria-live="polite">
        <LookupResult result={result} />
      </div>
    </div>
  )
}

function LookupResult({ result }) {
  if (result.isUninitialized) return null
  if (result.isFetching) return <p className="flex items-center gap-2 text-muted"><Spinner /> Looking up the book…</p>
  if (result.error) {
    const err = parseApiError(result.error)
    return result.error.status === 404
      ? (
        <div className="border border-line bg-paper-low p-6">
          <p className="font-serif text-xl">We couldn&rsquo;t find that ISBN.</p>
          <p className="mt-2 text-sm text-muted">It may be very new or a local edition. Try searching by title instead.</p>
          <Link to="/discover" className="btn-secondary mt-4 inline-flex">Search by title</Link>
        </div>
      )
      : <Alert type="error">{err.message}</Alert>
  }
  const data = result.data
  if (!data) return null
  const store = data.storeBook?.book
  const ext = data.external?.book
  const title = store?.title ?? ext?.title
  const authors = (store?.authors ?? ext?.authors ?? []).join(', ')
  const cover = store?.coverImageUrl ?? ext?.coverUrl
  const libraryItemId = data.storeBook?.libraryItemId ?? data.external?.libraryItemId

  return (
    <article className="flex flex-col gap-6 border border-line bg-white p-5 sm:flex-row sm:p-6">
      <div className="w-32 shrink-0 sm:w-40"><BookCover title={title} author={authors} src={cover} /></div>
      <div className="min-w-0 flex-1">
        <p className="eyebrow">Identified</p>
        <h2 className="mt-1 font-serif text-2xl font-medium leading-tight">{title}</h2>
        {ext?.subtitle && <p className="text-sm text-muted">{ext.subtitle}</p>}
        {authors && <p className="mt-1 text-sm text-muted">By {authors}</p>}
        <p className="mt-2 font-mono text-xs text-muted">
          {[ext?.publisher, ext?.publishedDate, ext?.pageCount && `${ext.pageCount} pages`, `ISBN ${data.isbn13}`].filter(Boolean).join(' · ')}
        </p>
        {!store && data.external && <p className="mt-1 text-xs text-muted">Details from {data.external.sourceLabel}.</p>}
        {data.unavailable?.length > 0 && !ext && (
          <p className="mt-1 text-xs text-muted">{data.unavailable.join(' and ')} didn&rsquo;t answer, so some details may be missing.</p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <AddToLibrary target={{ isbn: data.isbn13 }} libraryItemId={libraryItemId} via="SCAN" />
          {store && (
            <>
              <Link to={`/book/${store.slug}`} className="btn-secondary">
                View in shop{store.fromPrice != null && <> · <span className="price">{formatPrice(store.fromPrice)}</span></>}
              </Link>
              <BookmarkButton bookId={store.id} title={store.title} variant="button" />
            </>
          )}
          {!store && (data.external?.storeSlug
            ? <Link to={`/book/${data.external.storeSlug}`} className="btn-secondary">View in shop</Link>
            : <span className="text-[13px] text-muted">Not sold on BookMarked yet.</span>)}
        </div>
      </div>
    </article>
  )
}
