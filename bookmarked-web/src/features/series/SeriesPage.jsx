import { Link, useParams } from 'react-router-dom'
import BookCover from '../../components/BookCover'
import { Alert, FullPageSpinner } from '../../components/ui'
import NotFoundPage from '../../pages/NotFoundPage'
import { parseApiError } from '../../utils/errors'
import { formatPrice } from '../../utils/format'
import AddToLibrary from '../discover/AddToLibrary'
import { useSeriesQuery } from './seriesApi'

/** /series/:slug — a series in reading order, numbered, with each book's link and "add to library". */
export default function SeriesPage() {
  const { slug } = useParams()
  const { data, error, isLoading } = useSeriesQuery(slug)
  if (isLoading) return <FullPageSpinner />
  if (error?.status === 404) return <NotFoundPage />
  if (error) return <div className="mx-auto max-w-3xl px-4 py-12"><Alert type="error">{parseApiError(error).message}</Alert></div>

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-12">
      <Link to="/books" className="link text-sm">← All books</Link>
      <p className="hand mt-4">read them in order</p>
      <h1 className="text-[40px] leading-tight sm:text-[52px]">{data.name}</h1>
      {data.description && <p className="mt-3 max-w-2xl text-[15px] text-muted">{data.description}</p>}
      <p className="mt-2 text-sm text-muted">{data.books.length} {data.books.length === 1 ? 'book' : 'books'}</p>

      {data.books.length === 0 ? (
        <p className="mt-10 rounded-xl border-2 border-dashed border-line bg-paper-card px-6 py-10 text-center text-muted">
          The books in this series aren’t in the shop right now.
        </p>
      ) : (
        <ol className="stagger mt-8 space-y-4">
          {data.books.map((e) => (
            <li key={e.book.id} className="flex gap-4 rounded-xl border border-line bg-paper-card p-4 sm:gap-5 sm:p-5">
              <span className="w-10 shrink-0 pt-1 text-center font-serif text-3xl text-forest sm:w-12 sm:text-4xl" aria-hidden="true">
                {e.label || e.number}
              </span>
              <Link to={`/book/${e.book.slug}`} className="w-16 shrink-0 sm:w-20">
                <BookCover title={e.book.title} src={e.book.coverImageUrl} />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="sr-only">Book {e.label || e.number}</p>
                <h2 className="font-serif text-xl leading-snug">
                  <Link to={`/book/${e.book.slug}`} className="hover:text-coral-deep">{e.book.title}</Link>
                </h2>
                <p className="text-[13px] text-muted">{e.book.authors.join(', ')}</p>
                {e.book.fromPrice != null && <p className="mt-1 text-sm font-semibold">From {formatPrice(e.book.fromPrice)}</p>}
                <div className="mt-3"><AddToLibrary target={{ bookId: e.book.id }} compact /></div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
