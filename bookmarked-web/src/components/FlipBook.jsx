import { Link } from 'react-router-dom'
import { formatPrice, FORMAT_LABELS } from '../utils/format'
import BookCover from './BookCover'
import BookmarkButton from './BookmarkButton'

/**
 * A book standing on a shelf that turns over when tapped: the cover on the front, and
 * rating, formats, price and links on the back.
 */
export default function FlipBook({ book, turned, onTurn, style }) {
  const author = book.authors?.join(', ')
  const rating = Number(book.avgRating) || 0
  return (
    <div role="listitem" className="w-36 shrink-0 snap-start animate-rise sm:w-40" style={style}>
      <div className="relative aspect-[2/3] [perspective:900px]">
        <div className={`relative h-full w-full transition-transform duration-500 ease-editorial [transform-style:preserve-3d] ${turned ? '[transform:rotateY(180deg)]' : ''}`}>
          <button type="button" onClick={onTurn} aria-expanded={turned}
                  aria-label={`${book.title} by ${author}. Turn over for details`}
                  className="absolute inset-0 rounded-[3px_6px_6px_3px] transition duration-300 ease-editorial [backface-visibility:hidden] hover:-translate-y-2 hover:-rotate-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral">
            <BookCover title={book.title} author={author} src={book.coverImageUrl} className="h-full" />
            {book.discountPercent > 0 && (
              <span className="absolute -left-1.5 top-3 -rotate-3 rounded-full bg-mustard px-2 py-0.5 text-[11px] font-semibold text-mustard-ink shadow-md">
                {book.discountPercent}% off
              </span>
            )}
          </button>
          <div aria-hidden={!turned}
               className="absolute inset-0 flex flex-col justify-between rounded-[3px_6px_6px_3px] border-[1.5px] border-line bg-[#FFF8E6] p-3 text-left shadow-cover [backface-visibility:hidden] [transform:rotateY(180deg)]">
            <div>
              <p className="line-clamp-3 font-serif text-[15px] leading-snug">{book.title}</p>
              <p className="mt-1 line-clamp-1 text-[11px] text-muted">{author}</p>
              <p className="mt-2 text-xs">
                {book.ratingCount > 0
                  ? <><span className="text-mustard" aria-hidden="true">★</span> {rating.toFixed(1)} · {book.ratingCount} {book.ratingCount === 1 ? 'review' : 'reviews'}</>
                  : <span className="font-hand text-lg text-coral">new on our shelves</span>}
              </p>
              {book.formats?.length > 0 && (
                <p className="mt-1 text-[11px] text-muted">{book.formats.map((f) => FORMAT_LABELS[f] ?? f).join(' · ')}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <p className="text-sm"><span className="text-[11px] text-muted">from </span><span className="price">{formatPrice(book.fromPrice)}</span></p>
              <Link to={`/book/${book.slug}`} tabIndex={turned ? 0 : -1}
                    className="block rounded-full bg-forest py-2 text-center text-xs font-semibold text-paper-card hover:bg-forest-deep">
                View the book
              </Link>
              <div className="flex items-center justify-between">
                <button type="button" onClick={onTurn} tabIndex={turned ? 0 : -1} className="py-1 text-[11px] underline underline-offset-2">Turn back</button>
                {turned && <BookmarkButton bookId={book.id} title={book.title} />}
              </div>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-4 line-clamp-1 text-sm font-medium">{book.title}</p>
      <p className="line-clamp-1 text-xs text-muted">{author}</p>
    </div>
  )
}
