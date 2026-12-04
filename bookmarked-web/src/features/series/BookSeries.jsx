import { Link } from 'react-router-dom'
import BookCover from '../../components/BookCover'
import { placeText, useBookSeriesQuery } from './seriesApi'

/** On a book's page: "Book 2 of 5 in …", the reading order as little covers, and what comes next. */
export default function BookSeries({ slug, bookId }) {
  const { data = [] } = useBookSeriesQuery(slug)
  if (data.length === 0) return null
  return (
    <div className="stagger mt-8 space-y-5">
      {data.map((s) => {
        const at = s.books.findIndex((e) => e.book.id === bookId)
        const prev = at > 0 ? s.books[at - 1] : null
        const next = at >= 0 && at < s.books.length - 1 ? s.books[at + 1] : null
        return (
          <section key={s.slug} aria-labelledby={`series-${s.slug}`} className="rounded-xl border border-line bg-paper-card p-5">
            <p className="hand">part of a series</p>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id={`series-${s.slug}`} className="font-serif text-2xl leading-snug">
                <Link to={`/series/${s.slug}`} className="hover:text-coral-deep">{s.name}</Link>
              </h2>
              <span className="rounded-full bg-mustard px-3 py-1 text-xs font-semibold text-mustard-ink">{placeText(s)}</span>
            </div>
            <ol className="no-scrollbar mt-4 flex gap-3 overflow-x-auto pb-1" aria-label="Reading order">
              {s.books.map((e) => {
                const here = e.book.id === bookId
                return (
                  <li key={e.book.id} className="w-16 shrink-0 sm:w-20">
                    <Link to={`/book/${e.book.slug}`} aria-current={here ? 'page' : undefined}
                          className={`block rounded-md p-1 transition ${here ? 'bg-kraft ring-2 ring-coral' : 'hover:bg-paper-low'}`}>
                      <BookCover title={e.book.title} src={e.book.coverImageUrl} compact />
                      <span className="mt-1 block text-center text-[11px] font-semibold tabular-nums text-muted">{e.label || e.number}</span>
                      <span className="sr-only">{e.book.title}</span>
                    </Link>
                  </li>
                )
              })}
            </ol>
            {(prev || next) && (
              <div className="mt-3 flex flex-wrap justify-between gap-3 text-sm">
                {prev ? <Link to={`/book/${prev.book.slug}`} className="link">← Before: {prev.book.title}</Link> : <span />}
                {next && <Link to={`/book/${next.book.slug}`} className="link font-medium">Read next: {next.book.title} →</Link>}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
