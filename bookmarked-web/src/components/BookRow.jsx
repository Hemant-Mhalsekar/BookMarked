import { Link } from 'react-router-dom'
import BookCard, { BookCardSkeleton } from './BookCard'

/** A titled row of book cards (home page, book page). Renders nothing when empty. */
export default function BookRow({ title, books, isLoading = false, link, linkLabel = 'See all' }) {
  if (!isLoading && (!books || books.length === 0)) return null
  return (
    <section className="reveal">
      <div className="flex items-end justify-between gap-4 border-b border-line pb-4">
        <h2 className="font-serif text-2xl font-medium tracking-tight sm:text-3xl">{title}</h2>
        {link && <Link to={link} className="link shrink-0 text-[13px]">{linkLabel}</Link>}
      </div>
      <div className="stagger mt-6 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
        {isLoading
          ? Array.from({ length: 6 }, (_, i) => <BookCardSkeleton key={i} />)
          : books.slice(0, 6).map((b) => <BookCard key={b.id} book={b} />)}
      </div>
    </section>
  )
}
