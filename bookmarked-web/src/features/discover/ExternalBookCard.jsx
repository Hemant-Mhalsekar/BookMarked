import { Link } from 'react-router-dom'
import BookCover from '../../components/BookCover'
import AddToLibrary from './AddToLibrary'
import { finderLink } from './discoverApi'

/** A book found outside the shop: where it came from, whether we sell it, and "add to library". */
export default function ExternalBookCard({ result, via = 'SEARCH' }) {
  const b = result.book
  const author = b.authors?.join(', ')
  const google = b.source === 'GOOGLE_BOOKS'
  return (
    <article className="flex gap-4 border-b border-dashed border-line py-6 last:border-b-0">
      <div className="w-20 shrink-0 sm:w-24">
        <BookCover title={b.title} author={author} src={b.coverUrl} />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="font-serif text-lg font-medium leading-snug">{b.title}</h3>
        {b.subtitle && <p className="line-clamp-1 text-[13px] text-muted">{b.subtitle}</p>}
        {author && <p className="mt-0.5 text-[13px] text-muted">By {author}</p>}
        <p className="mt-1 font-mono text-xs text-muted">
          {[b.publisher, b.publishedDate ?? b.firstPublishYear, b.pageCount && `${b.pageCount} pages`, b.isbn13 && `ISBN ${b.isbn13}`]
            .filter(Boolean).join(' · ')}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {result.storeSlug ? (
            <Link to={`/book/${result.storeSlug}`} className="rounded-full bg-mustard px-3 py-1 text-xs font-semibold text-mustard-ink hover:bg-mustard/80">
              Sold by BookMarked · View in shop
            </Link>
          ) : (
            <span className="rounded-full border border-line px-3 py-1 text-xs text-muted">Found on {result.sourceLabel}</span>
          )}
          <AddToLibrary target={{ source: b.source, ref: b.ref }} libraryItemId={result.libraryItemId} via={via} compact />
          <Link to={finderLink(b.title, b.authors)} className="text-xs font-medium text-forest underline underline-offset-4 hover:text-ink">
            Where to read it
          </Link>
          {b.infoUrl?.startsWith('https://') && (
            <a href={b.infoUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-muted underline underline-offset-4 hover:text-ink">
              {google ? 'View on Google Books' : 'View on Open Library'}<span className="sr-only"> (opens a new tab)</span>
            </a>
          )}
        </div>
      </div>
    </article>
  )
}
