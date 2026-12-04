import { useState } from 'react'
import { Alert, Spinner } from '../../components/ui'
import { parseApiError } from '../../utils/errors'
import { useLazyCoverCandidatesQuery } from './adminCatalogApi'

/**
 * Finds a cover for the book being edited: searches Open Library by title and author and
 * shows the covers it has; clicking one fills in the cover URL (saved with the book).
 */
export default function CoverFinder({ title, author, current, onPick }) {
  const [find, { data, error, isFetching }] = useLazyCoverCandidatesQuery()
  const [searched, setSearched] = useState(null)
  const ready = (title ?? '').trim().length >= 2

  const search = () => {
    const q = { title: title.trim(), author: author?.trim() || undefined }
    setSearched(q)
    find(q, true)
  }

  return (
    <div className="space-y-3">
      <button type="button" onClick={search} disabled={!ready || isFetching} className="btn-secondary !min-h-0 py-2 text-sm">
        {isFetching ? <Spinner className="h-4 w-4" /> : null}
        Find a cover
      </button>
      {!ready && <p className="text-xs text-slate-500">Enter the title first.</p>}
      {error && <Alert type="error">{parseApiError(error).message}</Alert>}
      {data && searched && !isFetching && (
        <div className="space-y-2">
          {data.unavailable.length > 0 && (
            <p className="text-xs text-amber-800">{data.unavailable.join(' and ')} didn’t answer; try again in a moment.</p>
          )}
          {data.candidates.length === 0 ? (
            <p className="text-sm text-slate-500">No covers found for “{searched.title}”. Check the title and author, or paste a link.</p>
          ) : (
            <>
              <p className="text-xs text-slate-500">Pick the cover of this edition. Matching titles come first.</p>
              <ul className="stagger grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {data.candidates.map((c) => {
                  const on = c.coverUrl === current
                  return (
                    <li key={c.coverUrl}>
                      <button type="button" onClick={() => onPick(c.coverUrl)} aria-pressed={on}
                              title={`${c.title}${c.authors?.length ? ` · ${c.authors.join(', ')}` : ''}${c.year ? ` · ${c.year}` : ''}`}
                              className={`group block w-full rounded-md p-1 text-left transition ${on ? 'ring-2 ring-brand-600' : 'hover:bg-slate-100'}`}>
                        <img src={c.previewUrl} alt={`Cover of ${c.title}`} loading="lazy"
                             className="aspect-[2/3] w-full rounded bg-slate-100 object-cover shadow-sm" />
                        <span className="mt-1 block truncate text-[11px] text-slate-600">{c.title}</span>
                        <span className="block truncate text-[10px] text-slate-400">
                          {c.year ?? ''}{c.sameTitle ? (c.year ? ' · ' : '') + 'same title' : ''}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              <p className="text-[11px] text-slate-400">Covers from {[...new Set(data.candidates.map((c) => c.sourceLabel))].join(' and ')}. Save the book to keep the one you picked.</p>
            </>
          )}
        </div>
      )}
    </div>
  )
}
