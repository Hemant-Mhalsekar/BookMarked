import { Link } from 'react-router-dom'
import { formatPrice } from '../utils/format'
import BookCover from './BookCover'
import BookmarkButton from './BookmarkButton'

export function Stars({ rating = 0, count }) {
  const value = Number(rating) || 0
  if (!count) return <span className="text-xs text-slate-400">No ratings yet</span>
  return (
    <span className="flex items-center gap-1 text-xs text-muted" aria-label={`Rated ${value} out of 5`}>
      <span className="text-mustard" aria-hidden="true">★</span>
      <span className="font-medium text-ink">{value.toFixed(1)}</span>
      <span>({count.toLocaleString('en-IN')})</span>
    </span>
  )
}

/** A book in a grid: a cover that lifts and tilts on hover, then title, author, rating and price. */
export default function BookCard({ book }) {
  const author = book.authors?.join(', ')
  const out = book.badges?.includes('OUT_OF_STOCK')
  return (
    <div className="group relative">
      <div className="absolute right-2 top-2 z-10 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
        <BookmarkButton bookId={book.id} title={book.title} />
      </div>
      <Link to={`/book/${book.slug}`} className="flex flex-col gap-3 focus-visible:outline-none">
        <div className={`relative ${out ? 'opacity-60' : ''}`}>
          <div className="shine rounded-[3px_6px_6px_3px] transition duration-300 ease-editorial group-hover:-translate-y-2 group-hover:-rotate-1 group-hover:shadow-lift group-focus-visible:ring-2 group-focus-visible:ring-coral">
            <BookCover title={book.title} author={author} src={book.coverImageUrl} />
          </div>
          {book.discountPercent > 0 && (
            <span className="absolute -left-1.5 top-3 -rotate-3 rounded-full bg-mustard px-2.5 py-0.5 text-[11px] font-semibold text-mustard-ink shadow-md">
              {book.discountPercent}% off
            </span>
          )}
        </div>
        <div className="space-y-1">
          <h3 className="line-clamp-2 text-[15px] font-medium leading-snug text-ink underline-offset-4 group-hover:underline">
            {book.title}
          </h3>
          <p className="line-clamp-1 text-[13px] text-muted">{author && `By ${author}`}</p>
          <Stars rating={book.avgRating} count={book.ratingCount} />
          <div className="flex items-baseline gap-2 pt-0.5">
            <span className="text-xs text-muted">from</span>
            <span className="price text-sm font-medium text-ink">{formatPrice(book.fromPrice)}</span>
            {book.discountPercent > 0 && <span className="price text-xs text-slate-400 line-through">{formatPrice(book.mrp)}</span>}
          </div>
          <div className="flex flex-wrap gap-1 pt-0.5">
            {out && <Badge tone="slate">Out of stock</Badge>}
            {!out && book.badges?.includes('LOW_STOCK') && <Badge tone="amber">Only {book.stockLeft} left</Badge>}
            {book.badges?.includes('EBOOK_AVAILABLE') && <Badge tone="brand">E-book</Badge>}
          </div>
        </div>
      </Link>
    </div>
  )
}

const tones = {
  brand: 'border border-forest/30 text-forest',
  amber: 'bg-mustard-soft text-mustard-ink',
  slate: 'bg-paper-low text-muted',
}

export function Badge({ tone = 'slate', children }) {
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>{children}</span>
}

export function BookCardSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <div className="skeleton aspect-[2/3] w-full rounded-[3px_6px_6px_3px]" />
      <div className="skeleton h-4 w-4/5 rounded" />
      <div className="skeleton h-3 w-1/2 rounded" />
      <div className="skeleton h-4 w-1/3 rounded" />
    </div>
  )
}
