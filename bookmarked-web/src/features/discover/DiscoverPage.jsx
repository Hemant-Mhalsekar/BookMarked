import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import BookCard from '../../components/BookCard'
import Shelf from '../../components/Shelf'
import BookCover from '../../components/BookCover'
import { Alert, Spinner } from '../../components/ui'
import { looksLikeIsbn } from '../../utils/isbn'
import { parseApiError } from '../../utils/errors'
import { useCategoriesQuery } from '../catalog/catalogApi'
import AddToLibrary from './AddToLibrary'
import ExternalBookCard from './ExternalBookCard'
import { SEARCH_FIELDS, useDiscoverSearchQuery, useForYouQuery } from './discoverApi'
import { readRecentDiscoveries } from './recentDiscoveries'

/** /discover — find any book: the shop first, then open catalogues (Open Library, Google Books). */
export default function DiscoverPage() {
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const field = params.get('field') ?? 'any'
  const [text, setText] = useState(q)
  const [fieldChoice, setFieldChoice] = useState(field)

  useEffect(() => {
    setText(q)
    setFieldChoice(field)
  }, [q, field])

  const submit = (e) => {
    e.preventDefault()
    const value = text.trim()
    if (value.length < 2) return
    // a pasted ISBN is searched as one, whatever the selector says
    const f = fieldChoice === 'any' && looksLikeIsbn(value) ? 'isbn' : fieldChoice
    setParams({ q: value, field: f })
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8 sm:py-12">
      <p className="hand -rotate-1">any book, anywhere</p>
      <h1 className="mt-1 text-[42px] leading-tight sm:text-[56px]">Find your next read.</h1>
      <p className="mt-3 max-w-2xl text-[15px] text-muted">
        Search by title, author, ISBN or publisher. We check our shelves first, then open catalogues, so you can keep
        track of any book, even ones we don&rsquo;t sell.
      </p>

      <form onSubmit={submit} role="search" className="mt-6 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="discover-field" className="sr-only">Search in</label>
        <select id="discover-field" value={fieldChoice} onChange={(e) => setFieldChoice(e.target.value)}
                className="input rounded-full sm:w-44">
          {SEARCH_FIELDS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
        <label htmlFor="discover-q" className="sr-only">Search books</label>
        <input id="discover-q" type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={120}
               placeholder="e.g. The Remains of the Day, Ursula Le Guin, 9780571258246" className="input flex-1 rounded-full px-5" />
        <button type="submit" className="btn-primary" disabled={text.trim().length < 2}>Search</button>
      </form>
      <div className="mt-4 flex flex-wrap gap-2.5">
        <Link to="/discover/scan" className="btn-accent">
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M8 8v8M11 8v8M14 8v8M17 8v8" /></svg>
          Scan a barcode
        </Link>
        <Link to="/discover/finder" className="btn-secondary">
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5M8.5 11h5M11 8.5v5" /></svg>
          Book Finder
        </Link>
        <Link to="/discover/scan?mode=isbn" className="btn-secondary">Type an ISBN</Link>
      </div>

      {q ? <Results q={q} field={field} /> : <Explore />}
    </div>
  )
}

export function Results({ q, field }) {
  const { data, isFetching, error } = useDiscoverSearchQuery({ q, field })

  if (isFetching && !data) {
    return <p className="mt-10 flex items-center gap-2 text-muted"><Spinner /> Searching…</p>
  }
  if (error) return <div className="mt-8"><Alert type="error">{parseApiError(error).message}</Alert></div>
  if (!data) return null

  const nothing = data.store.length === 0 && data.external.length === 0
  return (
    <div className="mt-10 space-y-12" aria-busy={isFetching}>
      {data.unavailable?.length > 0 && (
        <Alert type="warning">
          {data.unavailable.join(' and ')} didn&rsquo;t answer just now, so results from outside the shop may be missing. Try again in a minute.
        </Alert>
      )}
      {nothing && (
        <div className="rounded-xl border-2 border-dashed border-line bg-paper-card px-6 py-10 text-center">
          <p className="font-serif text-xl">No books matched &ldquo;{q}&rdquo;.</p>
          <p className="mt-2 text-sm text-muted">Check the spelling, search by author instead, or try the ISBN from the back cover.</p>
          <Link to={`/library?add=manual&title=${encodeURIComponent(q)}`} className="btn-secondary mt-5">Add it by hand</Link>
        </div>
      )}

      {data.store.length > 0 && (
        <section aria-labelledby="in-shop">
          <h2 id="in-shop" className="section-title">In the BookMarked shop</h2>
          <ul className="stagger mt-5 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
            {data.store.map((r) => (
              <li key={r.book.id} className="flex flex-col gap-2">
                <BookCard book={r.book} />
                <AddToLibrary target={{ bookId: r.book.id }} libraryItemId={r.libraryItemId} compact />
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.external.length > 0 && (
        <section aria-labelledby="elsewhere">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="elsewhere" className="section-title">Found elsewhere</h2>
            <p className="text-xs text-muted">
              {data.externalSource === 'GOOGLE_BOOKS' ? <GoogleAttribution /> : <>Book data from <a className="underline underline-offset-4" href="https://openlibrary.org" target="_blank" rel="noopener noreferrer">Open Library</a></>}
            </p>
          </div>
          <div className="mt-3 rounded-xl border border-line bg-paper-card px-5">
            {data.external.map((r) => <ExternalBookCard key={`${r.book.source}:${r.book.ref}`} result={r} />)}
          </div>
        </section>
      )}
    </div>
  )
}

/** Google's terms ask for this wording wherever their results are shown. */
function GoogleAttribution() {
  return <span className="font-medium text-ink">Powered by Google</span>
}

function Explore() {
  const { data: categories } = useCategoriesQuery()
  const [recent] = useState(readRecentDiscoveries)
  const navigate = useNavigate()

  return (
    <div className="mt-12 space-y-14">
      <ForYou />
      {recent.length > 0 && (
        <section aria-labelledby="recent" className="reveal">
          <h2 id="recent" className="section-title">Recently discovered</h2>
          <ul className="no-scrollbar mt-5 flex gap-5 overflow-x-auto pb-2">
            {recent.map((b) => (
              <li key={b.key} className="w-28 shrink-0">
                <button type="button" className="block w-full text-left"
                        onClick={() => navigate(`/discover?${new URLSearchParams(b.isbn13 ? { q: b.isbn13, field: 'isbn' } : { q: b.title, field: 'title' })}`)}>
                  <BookCover title={b.title} author={b.authors.join(', ')} src={b.coverUrl} compact />
                  <span className="mt-2 line-clamp-2 block text-[13px] font-medium">{b.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {categories?.length > 0 && (
        <section aria-labelledby="genres" className="reveal">
          <h2 id="genres" className="section-title">Explore by genre</h2>
          <ul className="mt-5 flex flex-wrap gap-2">
            {categories.map((c) => (
              <li key={c.slug}>
                <Link to={`/books?category=${encodeURIComponent(c.slug)}`}
                      className="chip">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

    </div>
  )
}

/** "Picked for you": books like the ones you bought (or readers' favourites until you've bought something). */
function ForYou() {
  const { data, isLoading } = useForYouQuery()
  if (isLoading) return <div className="skeleton h-72 rounded-xl" aria-hidden="true" />
  if (!data?.picks?.length) return null
  return (
    <section aria-labelledby="for-you" className="rounded-2xl border border-line bg-paper-card px-5 pb-8 pt-7 sm:px-8">
      <p className="hand">{data.personal ? 'because of what you bought' : 'a good place to start'}</p>
      <h2 id="for-you" className="section-title">{data.personal ? 'Picked for you' : 'Readers love these'}</h2>
      {!data.personal && (
        <p className="mt-2 text-sm text-muted">Buy a book or rate one on your shelves, and we&rsquo;ll pick books for you here.</p>
      )}
      <Shelf align="start" className="mt-6" label={data.personal ? 'Picked for you' : 'Readers love these'}>
        {data.picks.map(({ book, reason }, i) => (
          <div key={book.id} role="listitem" className="w-36 shrink-0 snap-start animate-rise sm:w-40" style={{ animationDelay: `${i * 50}ms` }}>
            <BookCard book={book} />
            {data.personal && <p className="mt-1.5 font-hand text-lg leading-tight text-wood">{reason.charAt(0).toLowerCase() + reason.slice(1)}</p>}
          </div>
        ))}
      </Shelf>
    </section>
  )
}
