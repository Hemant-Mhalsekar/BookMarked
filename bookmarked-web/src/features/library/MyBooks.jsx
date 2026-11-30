import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import BookCover from '../../components/BookCover'
import { Alert, Spinner } from '../../components/ui'
import { parseApiError } from '../../utils/errors'
import {
  OWNERSHIP_LABELS, STATUS_LABELS,
  useLibraryItemsQuery, useLibraryStatsQuery, useRemoveLibraryItemMutation, useUpdateLibraryItemMutation,
} from './collectionApi'

/** The shelves: each maps to the API's status / ownership filters. */
const SHELVES = [
  { key: 'all', label: 'All' },
  { key: 'owned', label: 'Owned', ownership: 'owned' },
  { key: 'reading', label: 'Currently reading', status: 'READING' },
  { key: 'want', label: 'Want to read', status: 'WANT_TO_READ' },
  { key: 'completed', label: 'Completed', status: 'COMPLETED' },
  { key: 'physical', label: 'Physical', ownership: 'physical' },
  { key: 'digital', label: 'Ebooks', ownership: 'digital' },
]

const SORTS = [
  { value: 'recent', label: 'Recently updated' },
  { value: 'title', label: 'Title' },
  { value: 'author', label: 'Author' },
  { value: 'rating', label: 'Your rating' },
]

/** /library "My books": every book you track, owned or not, from the shop or anywhere else. */
export default function MyBooks() {
  const [params, setParams] = useSearchParams()
  const shelf = SHELVES.find((s) => s.key === params.get('shelf')) ?? SHELVES[0]
  const sort = params.get('sort') ?? 'recent'
  const [text, setText] = useState(params.get('q') ?? '')
  const q = params.get('q') ?? ''

  const { data: stats } = useLibraryStatsQuery()
  const { data: items, isLoading, isFetching, error } = useLibraryItemsQuery({
    status: shelf.status, ownership: shelf.ownership, q, sort,
  })

  const set = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    setParams(next, { replace: true })
  }

  return (
    <div>
      {stats && stats.total > 0 && (
        <dl className="grid grid-cols-2 border border-line sm:grid-cols-4">
          {[
            ['Books', stats.total],
            ['Reading', stats.reading],
            ['Completed', stats.completed],
            ['Owned', stats.physical + stats.digital + stats.both],
          ].map(([label, n]) => (
            <div key={label} className="border-line p-4 [&:not(:last-child)]:border-r max-sm:[&:nth-child(2)]:border-r-0 max-sm:[&:nth-child(-n+2)]:border-b">
              <dt className="eyebrow">{label}</dt>
              <dd className="mt-1 font-serif text-3xl">{n}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Shelves" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          {SHELVES.map((s) => (
            <button key={s.key} type="button" aria-pressed={s.key === shelf.key}
                    onClick={() => set({ shelf: s.key === 'all' ? null : s.key })}
                    className={`whitespace-nowrap border px-3 py-1.5 text-[13px] ${s.key === shelf.key ? 'border-ink bg-ink text-paper' : 'border-line hover:border-ink'}`}>
              {s.label}
            </button>
          ))}
        </nav>
        <div className="flex gap-2">
          <form role="search" className="flex-1" onSubmit={(e) => { e.preventDefault(); set({ q: text.trim() }) }}>
            <label htmlFor="lib-q" className="sr-only">Search your books</label>
            <input id="lib-q" type="search" value={text} onChange={(e) => setText(e.target.value)}
                   onBlur={() => text.trim() !== q && set({ q: text.trim() })}
                   placeholder="Search your books" maxLength={100} className="input py-2 text-sm" />
          </form>
          <label htmlFor="lib-sort" className="sr-only">Sort</label>
          <select id="lib-sort" value={sort} onChange={(e) => set({ sort: e.target.value === 'recent' ? null : e.target.value })}
                  className="input w-auto py-2 text-sm">
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      {error && <div className="mt-4"><Alert type="error">{parseApiError(error).message}</Alert></div>}
      {isLoading && <p className="mt-10 flex items-center gap-2 text-muted"><Spinner /> Loading your books…</p>}

      {items?.length === 0 && (
        <div className="mt-8 border border-line bg-paper-low px-6 py-12 text-center">
          {stats?.total === 0 ? (
            <>
              <p className="font-serif text-2xl">Start your shelf.</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted">
                Scan the books on your shelves, search for ones you want to read, or add books from the shop. They don&rsquo;t need to be bought here.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Link to="/discover/scan" className="btn-primary">Scan a barcode</Link>
                <Link to="/discover" className="btn-secondary">Find a book</Link>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">No books on this shelf{q && <> matching &ldquo;{q}&rdquo;</>}.</p>
          )}
        </div>
      )}

      <ul className="mt-6 divide-y divide-line border-t border-line" aria-busy={isFetching}>
        {items?.map((item) => <ItemRow key={item.id} item={item} />)}
      </ul>
    </div>
  )
}

function ItemRow({ item }) {
  const [update, { isLoading: saving }] = useUpdateLibraryItemMutation()
  const [remove, { isLoading: removing }] = useRemoveLibraryItemMutation()
  const [error, setError] = useState(null)
  const w = item.work
  const authors = w.authors.join(', ')

  const patch = async (body) => {
    setError(null)
    try {
      await update({ id: item.id, ...body }).unwrap()
    } catch (e) {
      setError(parseApiError(e).message)
    }
  }

  const drop = async () => {
    if (!window.confirm(`Remove “${w.title}” from your library? Your notes and rating for it will be deleted.`)) return
    try {
      await remove(item.id).unwrap()
    } catch (e) {
      setError(parseApiError(e).message)
    }
  }

  return (
    <li className="flex gap-4 py-5">
      <div className="w-16 shrink-0 sm:w-20">
        {w.storeSlug
          ? <Link to={`/book/${w.storeSlug}`}><BookCover title={w.title} author={authors} src={w.coverUrl} compact /></Link>
          : <BookCover title={w.title} author={authors} src={w.coverUrl} compact />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <h3 className="font-serif text-lg font-medium leading-snug">
              {w.storeSlug ? <Link to={`/book/${w.storeSlug}`} className="hover:underline">{w.title}</Link> : w.title}
            </h3>
            {authors && <p className="text-[13px] text-muted">{authors}</p>}
          </div>
          <p className="text-xs text-muted">{OWNERSHIP_LABELS[item.ownership]}</p>
        </div>

        {item.status === 'READING' && (
          <div className="mt-2 max-w-xs">
            <div className="h-1 bg-line" aria-hidden="true"><div className="h-1 bg-sage" style={{ width: `${item.progressPercent ?? 0}%` }} /></div>
            <p className="mt-1 font-mono text-[11px] text-muted">{item.progressPercent ?? 0}% read</p>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
          <label className="sr-only" htmlFor={`status-${item.id}`}>Reading status for {w.title}</label>
          <select id={`status-${item.id}`} value={item.status} disabled={saving}
                  onChange={(e) => patch({ status: e.target.value })} className="input w-auto py-1.5 text-[13px]">
            {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <label className="sr-only" htmlFor={`own-${item.id}`}>Ownership of {w.title}</label>
          <select id={`own-${item.id}`} value={item.ownership} disabled={saving}
                  onChange={(e) => patch({ ownership: e.target.value })} className="input w-auto py-1.5 text-[13px]">
            {Object.entries(OWNERSHIP_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <RatingInput value={item.rating ?? 0} title={w.title} disabled={saving} onChange={(rating) => patch({ rating })} />
          <button type="button" onClick={drop} disabled={removing} className="ml-auto text-xs text-muted underline underline-offset-4 hover:text-coral-deep">
            Remove
          </button>
        </div>
        {error && <p className="mt-1 text-xs text-coral-deep" role="alert">{error}</p>}
      </div>
    </li>
  )
}

/** Five stars as radio-like buttons; choosing the current rating again clears it. */
function RatingInput({ value, title, disabled, onChange }) {
  return (
    <div role="group" aria-label={`Your rating for ${title}`} className="flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" disabled={disabled} aria-pressed={value === n}
                aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => onChange(value === n ? 0 : n)}
                className={`px-0.5 text-lg leading-none ${n <= value ? 'text-mustard' : 'text-line hover:text-mustard/60'}`}>
          ★
        </button>
      ))}
    </div>
  )
}
