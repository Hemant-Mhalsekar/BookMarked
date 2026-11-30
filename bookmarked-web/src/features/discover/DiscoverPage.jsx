import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import BookCard from '../../components/BookCard'
import BookCover from '../../components/BookCover'
import { Alert, Spinner } from '../../components/ui'
import { looksLikeIsbn } from '../../utils/isbn'
import { parseApiError } from '../../utils/errors'
import { useCategoriesQuery, useHomeQuery } from '../catalog/catalogApi'
import AddToLibrary from './AddToLibrary'
import ExternalBookCard from './ExternalBookCard'
import { SEARCH_FIELDS, useDiscoverSearchQuery } from './discoverApi'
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
      <p className="eyebrow">Discover</p>
      <h1 className="mt-2 font-serif text-4xl font-medium tracking-tight sm:text-5xl">Find your next read.</h1>
      <p className="mt-3 max-w-2xl text-[15px] text-muted">
        Search by title, author, ISBN or publisher. We check our shelves first, then open catalogues, so you can keep
        track of any book, even ones we don&rsquo;t sell.
      </p>

      <form onSubmit={submit} role="search" className="mt-6 flex flex-col gap-2 sm:flex-row">
        <label htmlFor="discover-field" className="sr-only">Search in</label>
        <select id="discover-field" value={fieldChoice} onChange={(e) => setFieldChoice(e.target.value)}
                className="input sm:w-40">
          {SEARCH_FIELDS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
        <label htmlFor="discover-q" className="sr-only">Search books</label>
        <input id="discover-q" type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={120}
               placeholder="e.g. The Remains of the Day, Ursula Le Guin, 9780571258246" className="input flex-1" />
        <button type="submit" className="btn-primary" disabled={text.trim().length < 2}>Search</button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2 text-[13px]">
        <Link to="/discover/scan" className="btn-secondary px-3 py-2">
          <span aria-hidden="true">▥</span> Scan a barcode
        </Link>
        <Link to="/discover/scan?mode=isbn" className="btn-secondary px-3 py-2">Type an ISBN</Link>
      </div>

      {q ? <Results q={q} field={field} /> : <Explore />}
    </div>
  )
}

function Results({ q, field }) {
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
        <div className="border border-line bg-paper-low px-6 py-10 text-center">
          <p className="font-serif text-xl">No books matched &ldquo;{q}&rdquo;.</p>
          <p className="mt-2 text-sm text-muted">Check the spelling, search by author instead, or try the ISBN from the back cover.</p>
        </div>
      )}

      {data.store.length > 0 && (
        <section aria-labelledby="in-shop">
          <h2 id="in-shop" className="section-title">In the BookMarked shop</h2>
          <ul className="mt-5 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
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
          <div className="mt-3 border-t border-line">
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
  const { data: home } = useHomeQuery()
  const [recent] = useState(readRecentDiscoveries)
  const navigate = useNavigate()
  const picks = home?.topRated?.slice(0, 5) ?? []

  return (
    <div className="mt-12 space-y-14">
      {recent.length > 0 && (
        <section aria-labelledby="recent">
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
        <section aria-labelledby="genres">
          <h2 id="genres" className="section-title">Explore by genre</h2>
          <ul className="mt-5 flex flex-wrap gap-2">
            {categories.map((c) => (
              <li key={c.slug}>
                <Link to={`/books?category=${encodeURIComponent(c.slug)}`}
                      className="inline-block border border-line px-3 py-1.5 text-[13px] hover:border-ink hover:bg-paper-low">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {picks.length > 0 && (
        <section aria-labelledby="picks">
          <h2 id="picks" className="section-title">Readers love these</h2>
          <ul className="mt-5 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
            {picks.map((b) => <li key={b.id}><BookCard book={b} /></li>)}
          </ul>
        </section>
      )}
    </div>
  )
}
