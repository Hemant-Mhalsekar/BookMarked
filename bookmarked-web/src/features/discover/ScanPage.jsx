import { useCallback, useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import BookCover from '../../components/BookCover'
import BookmarkButton from '../../components/BookmarkButton'
import { Alert, Spinner } from '../../components/ui'
import { coverColours } from '../../utils/coverColours'
import { parseApiError } from '../../utils/errors'
import { formatPrice } from '../../utils/format'
import { isbnFromBarcode, toIsbn13 } from '../../utils/isbn'
import { selectUser } from '../auth/authSlice'
import { useAddLibraryItemMutation } from '../library/collectionApi'
import { cameraProblem, createBookBarcodeDetector } from './barcodeScanner'
import CoverLookup from './CoverLookup'
import { readCover } from './coverReader'
import { useLazyIsbnLookupQuery } from './discoverApi'
import { rememberDiscovery } from './recentDiscoveries'

const canUseCamera = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

/** Where a scanned book can go, as big friendly choices. */
const CHOICES = [
  { key: 'paper', label: "It's on my shelf", sub: 'I own a paper copy', body: { ownership: 'PHYSICAL' }, shelf: 'your Owned shelf', colour: 'bg-forest',
    icon: 'M4 19V5a1 1 0 0 1 1-1h4v16H5a1 1 0 0 1-1-1zM9 4h4v16H9zM14 5.5l3.5-1 3 14-3.5 1z' },
  { key: 'reading', label: "I'm reading it", sub: 'Track my progress', body: { status: 'READING' }, shelf: 'Currently reading', colour: 'bg-coral',
    icon: 'M3 5.5C5 4.5 8 4.5 12 6.5c4-2 7-2 9-1V19c-2-1-5-1-9 1-4-2-7-2-9-1zM12 6.5V20' },
  { key: 'want', label: 'Want to read', sub: 'Add to my pile', body: { status: 'WANT_TO_READ' }, shelf: 'Want to read', colour: 'bg-wood',
    icon: 'M7 3.5h10a1 1 0 0 1 1 1V21l-6-4-6 4V4.5a1 1 0 0 1 1-1z' },
  { key: 'digital', label: 'I have the e-book', sub: 'A digital copy', body: { ownership: 'DIGITAL' }, shelf: 'your E-books shelf', colour: 'bg-plum',
    icon: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM10 18h4' },
]

/** /discover/scan: point the camera at a book's barcode (or type the ISBN) to identify it and shelve it. */
export default function ScanPage() {
  const [params] = useSearchParams()
  const [camera, setCamera] = useState('off') // off | starting | on
  const [problem, setProblem] = useState(canUseCamera() ? null : cameraProblem({ name: 'NotFoundError' }))
  const [hint, setHint] = useState(null)
  const [manual, setManual] = useState('')
  const [manualError, setManualError] = useState(null)
  const [showResult, setShowResult] = useState(false)
  const [added, setAdded] = useState(null)
  // a cover photo being read: { phase, progress, preview, query }
  const [cover, setCover] = useState(null)
  const fileRef = useRef(null)
  // photos are shown from object URLs; let go of each one once it's no longer on screen
  const preview = cover?.preview
  useEffect(() => () => {
    if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
  }, [preview])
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
    setCover(null)
    setHint(null)
    setAdded(null)
    setShowResult(true)
    lookup(isbn13, true)
  }

  const reset = () => {
    setShowResult(false)
    setAdded(null)
    setManual('')
    setCover(null)
  }

  // read the cover in a canvas or <img>; preview is what we show beside the results
  const readFrom = async (source, preview) => {
    setShowResult(false)
    setAdded(null)
    setCover({ phase: 'reading', progress: 0, preview })
    try {
      const query = await readCover(source, (progress) => setCover((c) => (c?.phase === 'reading' ? { ...c, progress } : c)))
      setCover({ phase: 'done', preview, query })
    } catch {
      setCover({ phase: 'failed', preview, query: '' })
    }
  }

  const snapCover = () => {
    const video = videoRef.current
    if (!video || video.readyState < 2) return
    const frame = document.createElement('canvas')
    frame.width = video.videoWidth
    frame.height = video.videoHeight
    frame.getContext('2d').drawImage(video, 0, 0)
    stop()
    readFrom(frame, frame.toDataURL('image/jpeg', 0.8))
  }

  const onPhoto = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    stop()
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => readFrom(img, url)
    img.onerror = () => {
      URL.revokeObjectURL(url)
      setCover({ phase: 'failed', preview: null, query: '' })
    }
    img.src = url
  }

  const start = async () => {
    reset()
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
      setManualError('That isn’t a valid ISBN. It’s the 10 or 13 digits near the barcode (an ISBN-10 may end in X).')
      return
    }
    setManualError(null)
    stop()
    find(isbn)
  }

  const found = showResult && !!result.data && !result.isFetching
  const statusText = camera === 'on' ? 'Looking for a barcode…' : camera === 'starting' ? 'Starting the camera…' : found ? 'Got it!' : 'Camera off'

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8 sm:py-12">
      <Link to="/discover" className="link text-sm">← Back to Discover</Link>
      <p className="hand mt-4">what&rsquo;s on your shelf?</p>
      <h1 className="text-[40px] leading-tight sm:text-[52px]">Scan a book</h1>
      <p className="mt-2 max-w-2xl text-[15px] text-muted">
        Hold the barcode on the back cover inside the frame, or snap the front cover. Both are read on your device:
        photos aren&rsquo;t uploaded, only the words we read are searched.
      </p>

      <div className="mt-8 flex flex-wrap items-start gap-10">
        <section aria-label="Camera" className="mx-auto w-full max-w-sm flex-[0_1_380px]">
          <div className="rounded-[36px] bg-ink p-3 shadow-lg">
            <div className="relative aspect-[3/4] overflow-hidden rounded-[26px] bg-[#6F5A44]">
              <video ref={videoRef} muted playsInline aria-label="Camera preview"
                     className={`h-full w-full object-cover ${camera === 'on' ? '' : 'invisible'}`} />
              <div className={`pointer-events-none absolute inset-x-[12%] bottom-[22%] h-28 overflow-hidden rounded-xl border-4 transition-colors ${found ? 'border-[#8FD19E]' : 'border-paper-card'} shadow-[0_0_0_999px_rgba(20,14,8,.35)]`} aria-hidden="true">
                {camera === 'on' && <span className="absolute inset-x-[4%] h-[3px] animate-laser bg-[#FF6B4A] shadow-[0_0_12px_3px_rgba(255,107,74,.7)]" />}
              </div>
              {found && (
                <span className="absolute left-1/2 top-[38%] flex h-16 w-16 -translate-x-1/2 animate-pop items-center justify-center rounded-full bg-forest shadow-lg" aria-hidden="true">
                  <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="#FBF7EF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                </span>
              )}
              <p className="absolute inset-x-0 top-5 text-center text-[13px] font-medium text-paper-card" aria-live="polite">{statusText}</p>
              {camera === 'starting' && <span className="absolute inset-0 flex items-center justify-center text-paper-card"><Spinner /></span>}
              {camera === 'off' && (
                <button type="button" onClick={start} disabled={!canUseCamera()}
                        className="absolute bottom-6 left-1/2 min-h-[48px] -translate-x-1/2 whitespace-nowrap rounded-full bg-mustard px-6 text-[15px] font-semibold text-mustard-ink shadow-lg transition hover:bg-[#d69b1f] disabled:opacity-50">
                  {found ? 'Scan another' : problem ? 'Try the camera again' : 'Start scanning'}
                </button>
              )}
              {camera === 'on' && (
                <div className="absolute inset-x-0 bottom-5 flex justify-center gap-2 px-3">
                  <button type="button" onClick={snapCover} className="min-h-[44px] rounded-full bg-mustard px-4 text-sm font-semibold text-mustard-ink shadow-lg">
                    Snap the front cover
                  </button>
                  <button type="button" onClick={stop} className="min-h-[44px] rounded-full bg-paper-card/90 px-4 text-sm font-medium">
                    Stop
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="mt-4 space-y-3">
            {hint && <Alert type="warning">{hint}</Alert>}
            {problem && <Alert type="error">{problem.text}</Alert>}
          </div>

          <form onSubmit={submitManual} className="mt-5">
            <label htmlFor="isbn-input" className="text-[13px] font-semibold">No barcode? Type the ISBN</label>
            <div className="mt-2 flex gap-2">
              <input id="isbn-input" value={manual} onChange={(e) => setManual(e.target.value)} inputMode="numeric"
                     autoFocus={params.get('mode') === 'isbn'} maxLength={20} placeholder="978…"
                     aria-invalid={!!manualError} aria-describedby={manualError ? 'isbn-error' : 'isbn-hint'}
                     className={`input flex-1 font-mono text-[15px] ${manualError ? 'input-error' : ''}`} />
              <button type="submit" className="btn rounded-lg bg-ink px-5 text-paper-card hover:bg-black">Find</button>
            </div>
            {manualError
              ? <p id="isbn-error" className="mt-1.5 text-xs text-coral-deep">{manualError}</p>
              : <p id="isbn-hint" className="mt-1.5 text-xs text-muted">ISBN-10 or ISBN-13, with or without dashes.</p>}
          </form>

          <div className="mt-5 rounded-xl border border-dashed border-line p-4">
            <p className="text-[13px] font-semibold">No barcode at all? Photograph the front cover</p>
            <p className="mt-1 text-xs text-muted">We read the title and author and show you matches to pick from.</p>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={onPhoto} className="sr-only"
                   tabIndex={-1} aria-hidden="true" />
            <button type="button" onClick={() => fileRef.current?.click()} disabled={cover?.phase === 'reading'}
                    className="btn-secondary mt-3 !min-h-[40px] text-sm">
              Take or choose a photo
            </button>
          </div>
        </section>

        <div className="min-w-0 flex-[999_1_480px]" aria-live="polite">
          {cover && <CoverLookup cover={cover} onAgain={() => { setCover(null); fileRef.current?.click() }} />}
          {!showResult && !cover && <Tips />}
          {showResult && result.isFetching && <p className="flex items-center gap-2 py-10 text-muted"><Spinner /> Looking up the book…</p>}
          {showResult && !result.isFetching && result.error && <NotFound error={result.error} onAgain={reset} />}
          {found && !added && <FoundCard data={result.data} onAdded={setAdded} onAgain={() => { reset(); start() }} />}
          {found && added && <ShelvedCard data={result.data} choice={added} onAgain={() => { reset(); start() }} />}
        </div>
      </div>
    </div>
  )
}

function Tips() {
  const tips = [
    ['Flip it over', 'The barcode is on the back cover, usually bottom right.'],
    ['Good light', 'Near a window or a lamp works best.'],
    ['Hold still', 'A second or two and we’ll recognise it.'],
  ]
  return (
    <div className="animate-rise rounded-xl border-2 border-dashed border-line bg-paper-card p-7 sm:p-9">
      <p className="hand">three little tips</p>
      <ol className="stagger mt-4 grid gap-6 sm:grid-cols-3">
        {tips.map(([title, text], i) => (
          <li key={title}>
            <span className="font-serif text-4xl text-forest">{i + 1}</span>
            <p className="font-semibold">{title}</p>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </li>
        ))}
      </ol>
    </div>
  )
}

function NotFound({ error, onAgain }) {
  if (error.status !== 404) return <Alert type="error">{parseApiError(error).message}</Alert>
  return (
    <div className="animate-rise rounded-xl border border-line bg-paper-card p-7">
      <p className="hand">hmm, no luck</p>
      <p className="font-serif text-2xl">We couldn&rsquo;t find that ISBN.</p>
      <p className="mt-2 text-sm text-muted">It may be very new or a local edition. Try searching by title instead.</p>
      <div className="mt-5 flex flex-wrap gap-2.5">
        <Link to="/discover" className="btn-primary">Search by title</Link>
        <Link to="/library?add=manual" className="btn-secondary">Add it by hand</Link>
        <button type="button" onClick={onAgain} className="btn-secondary">Try another</button>
      </div>
    </div>
  )
}

/** Title, authors and cover from whichever source found the book. */
function describe(data) {
  const store = data.storeBook?.book
  const ext = data.external?.book
  return {
    store,
    ext,
    title: store?.title ?? ext?.title,
    authors: (store?.authors ?? ext?.authors ?? []).join(', '),
    cover: store?.coverImageUrl ?? ext?.coverUrl,
    libraryItemId: data.storeBook?.libraryItemId ?? data.external?.libraryItemId,
    shopSlug: store?.slug ?? data.external?.storeSlug,
  }
}

function FoundCard({ data, onAdded, onAgain }) {
  const user = useSelector(selectUser)
  const navigate = useNavigate()
  const location = useLocation()
  const [add, { isLoading }] = useAddLibraryItemMutation()
  const [error, setError] = useState(null)
  const d = describe(data)
  const staff = user?.accountType === 'STAFF'

  const choose = async (choice) => {
    if (!user) {
      navigate('/login', { state: { from: location } })
      return
    }
    setError(null)
    try {
      const res = await add({ isbn: data.isbn13, ...choice.body, via: 'SCAN' }).unwrap()
      onAdded({ ...choice, created: res.created })
    } catch (e) {
      setError(parseApiError(e).message)
    }
  }

  return (
    <article className="relative animate-rise rounded-xl border border-line bg-paper-card p-6 shadow-lg sm:p-9">
      <p className="absolute -top-5 right-6 animate-stamp rounded-lg border-[3px] border-coral bg-paper-card px-3.5 font-hand text-[28px] text-coral">found it!</p>
      <div className="flex flex-wrap gap-6">
        <div className="w-28 shrink-0 sm:w-36"><BookCover title={d.title} author={d.authors} src={d.cover} /></div>
        <div className="min-w-0 flex-[1_1_220px]">
          <h2 className="font-serif text-3xl font-medium leading-tight sm:text-4xl">{d.title}</h2>
          {d.ext?.subtitle && <p className="text-sm text-muted">{d.ext.subtitle}</p>}
          {d.authors && <p className="mt-2 text-base text-muted">{d.authors}</p>}
          <p className="mt-3 text-[13px] text-muted">
            {[d.ext?.publisher, d.ext?.publishedDate, d.ext?.pageCount && `${d.ext.pageCount} pages`, `ISBN ${data.isbn13}`].filter(Boolean).join(' · ')}
          </p>
          <p className="mt-1 text-[13px] text-muted">
            {d.store ? 'Sold here at BookMarked' : data.external ? `Details from ${data.external.sourceLabel} · not sold on BookMarked yet` : ''}
          </p>
          {d.shopSlug && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link to={`/book/${d.shopSlug}`} className="btn-secondary">
                View in shop{d.store?.fromPrice != null && <> · <span className="price">{formatPrice(d.store.fromPrice)}</span></>}
              </Link>
              {d.store && <BookmarkButton bookId={d.store.id} title={d.store.title} variant="button" />}
            </div>
          )}
        </div>
      </div>

      {!staff && (d.libraryItemId ? (
        <p className="mt-7 rounded-lg bg-forest-soft px-4 py-3 text-sm">
          <span aria-hidden="true">✓ </span>Already on your shelves. <Link to="/library" className="link">See it there</Link>
        </p>
      ) : (
        <>
          <h3 className="mb-3.5 mt-8 font-serif text-2xl font-medium">Where does it go?</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {CHOICES.map((c) => (
              <button key={c.key} type="button" disabled={isLoading} onClick={() => choose(c)}
                      className="flex min-h-[72px] items-center gap-3.5 rounded-xl border-[1.5px] border-line bg-paper p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:border-forest hover:bg-paper-card disabled:opacity-60">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${c.colour}`} aria-hidden="true">
                  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="#FBF7EF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={c.icon} /></svg>
                </span>
                <span>
                  <span className="block text-[15px] font-semibold">{c.label}</span>
                  <span className="block text-[13px] text-muted">{c.sub}</span>
                </span>
              </button>
            ))}
          </div>
          {!user && <p className="mt-3 text-[13px] text-muted">You&rsquo;ll be asked to log in first.</p>}
        </>
      ))}
      {error && <p className="mt-3 text-sm text-coral-deep" role="alert">{error}</p>}
      <button type="button" onClick={onAgain} className="mt-5 py-2 text-[13px] text-muted underline underline-offset-4">Not this book? Scan again</button>
    </article>
  )
}

function ShelvedCard({ data, choice, onAgain }) {
  const d = describe(data)
  const { bg, fg, light } = coverColours(d.title ?? '')
  return (
    <div className="animate-rise overflow-hidden rounded-xl bg-forest p-6 text-paper-card sm:p-9" role="status">
      <p className="font-hand text-3xl text-mustard">{choice.created ? 'on the shelf it goes' : 'it was already there'}</p>
      <h2 className="mt-1 font-serif text-3xl font-medium leading-tight sm:text-4xl">
        {d.title} is in {choice.created ? choice.shelf : 'your library'}
      </h2>
      <div className="mt-7 flex h-44 items-end gap-1.5 overflow-hidden rounded-t-lg bg-kraft px-6 pt-6" aria-hidden="true">
        {[['#C2562F', 40, 120], ['#8FA58C', 34, 104], ['#6B2D4F', 44, 128]].map(([c, w, h]) => (
          <span key={c} className="rounded-t-[3px]" style={{ width: w, height: h, background: c }} />
        ))}
        <span className={`flex h-[134px] w-[42px] animate-drop items-center justify-center rounded-t-[3px] ${light ? 'border-2 border-b-0 border-ink' : ''}`} style={{ background: bg, color: fg }}>
          <span className="max-h-[120px] overflow-hidden whitespace-nowrap font-serif text-[13px] [transform:rotate(180deg)] [writing-mode:vertical-rl]">{d.title}</span>
        </span>
      </div>
      <div className="plank rounded-t-none" aria-hidden="true" />
      <div className="mt-8 flex flex-wrap gap-2.5">
        <button type="button" onClick={onAgain} className="btn-accent">Scan another book</button>
        <Link to="/library" className="btn border-[1.5px] border-paper-card text-paper-card hover:bg-white/10">See my shelves</Link>
      </div>
    </div>
  )
}
