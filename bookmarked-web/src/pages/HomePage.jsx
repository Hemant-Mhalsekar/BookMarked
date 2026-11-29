import { useMemo, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import BookCard, { BookCardSkeleton } from '../components/BookCard'
import BookCover from '../components/BookCover'
import BookRow from '../components/BookRow'
import PromoBanners from '../components/PromoBanners'
import StripeBars from '../components/StripeBars'
import { selectUser } from '../features/auth/authSlice'
import { useCategoriesQuery, useHomeQuery, useSearchBooksQuery } from '../features/catalog/catalogApi'
import { useRecentBooks } from '../features/catalog/recentlyViewed'
import { formatPrice } from '../utils/format'

const ArrowRight = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="M4 10h12m-5-5 5 5-5 5" strokeLinecap="square" />
  </svg>
)

export default function HomePage() {
  const user = useSelector(selectUser)
  const { data: categories = [] } = useCategoriesQuery()
  const { data: home, isLoading } = useHomeQuery()
  const recent = useRecentBooks()

  // trending: real best sellers once there are enough sales, otherwise the editors' picks
  const trending = home?.bestSellers?.length >= 3 ? home.bestSellers : home?.featured ?? []
  const trendingAreBestSellers = home?.bestSellers?.length >= 3
  const heroBooks = (home?.featured?.length ? home.featured : home?.newArrivals ?? []).slice(0, 2)
  const bestDiscount = Math.max(0, ...[...(home?.featured ?? []), ...(home?.newArrivals ?? [])].map((b) => b.discountPercent ?? 0))

  return (
    <div>
      <Hero user={user} books={heroBooks} discount={bestDiscount} />
      {home?.banners?.length > 0 && <PromoBanners banners={home.banners} />}

      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-8">
          <Trending books={trending} isLoading={isLoading} bestSellers={trendingAreBestSellers} />
        </div>
      </section>

      {categories.length > 0 && <BrowseGenres categories={categories} />}

      <div className="mx-auto max-w-7xl space-y-16 px-4 py-16 sm:px-8">
        <BookRow title="Pick Up Where You Left Off" books={recent} />
        <BookRow title="New Arrivals" books={home?.newArrivals} isLoading={isLoading} link="/books?sort=newest" />
      </div>

      {home?.ebooks?.length > 0 && <EbooksCorner books={home.ebooks} />}

      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-8">
        <BookRow title="Top Rated" books={home?.topRated} link="/books?sort=rating&minRating=4" />
      </div>
    </div>
  )
}

function Hero({ user, books, discount }) {
  const month = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date())
  return (
    <section className="bg-sage px-3 pt-3 sm:px-8 sm:pt-6">
      <div className="relative mx-auto max-w-7xl overflow-hidden bg-paper">
        <div className="grid items-center gap-10 px-6 pb-10 pt-12 sm:px-10 md:grid-cols-[1.15fr_1fr] md:pb-14 md:pt-16 lg:px-14">
          <div>
            <p className="eyebrow">Paperback · Hardcover · E-book</p>
            <h1 className="mt-4 text-[40px] leading-[1.05] sm:text-6xl lg:text-[72px] lg:leading-[78px]">
              What Book Are You Looking For?
            </h1>
            <p className="mt-6 max-w-md text-[15px] leading-relaxed text-muted">
              Not sure what to read next? Browse the shelves, bookmark what catches your eye, and read e-books right in
              your browser.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <Link to="/books" className="group inline-flex items-stretch border border-ink text-sm font-medium text-ink">
                <span className="px-5 py-3 transition-colors group-hover:bg-paper-low">Explore Books</span>
                <span className="flex items-center bg-ink px-3.5 text-paper"><ArrowRight /></span>
              </Link>
              {!user ? (
                <Link to="/signup" className="link text-[13px]">Create a free account</Link>
              ) : (
                <span className="text-[13px] text-muted">Free delivery on orders over ₹499</span>
              )}
            </div>
          </div>

          <div className="relative mx-auto hidden h-[360px] w-full max-w-md md:block" aria-hidden={books.length === 0}>
            {books[0] && (
              <Link to={`/book/${books[0].slug}`} className="absolute left-0 top-2 w-[46%] -rotate-3 bg-sage p-4 transition duration-[250ms] ease-editorial hover:-rotate-1">
                <BookCover title={books[0].title} author={books[0].authors?.join(', ')} src={books[0].coverImageUrl} className="shadow-cover" />
              </Link>
            )}
            {books[1] && (
              <Link to={`/book/${books[1].slug}`} className="absolute right-4 top-16 w-[46%] rotate-3 bg-mustard p-4 transition duration-[250ms] ease-editorial hover:rotate-1">
                <BookCover title={books[1].title} author={books[1].authors?.join(', ')} src={books[1].coverImageUrl} className="shadow-cover" />
              </Link>
            )}
            {discount > 0 && (
              <span className="absolute right-0 top-0 flex h-20 w-20 flex-col items-center justify-center rounded-full bg-mustard text-center text-mustard-ink">
                <span className="text-[11px] font-medium leading-none">up to</span>
                <span className="text-lg font-semibold leading-tight">{discount}%</span>
                <span className="text-[11px] font-medium leading-none">off</span>
              </span>
            )}
          </div>
        </div>

        <div className="mx-6 flex flex-wrap items-center justify-between gap-3 border-t border-line py-5 sm:mx-10 lg:mx-14">
          <p className="text-[13px] text-muted">
            <span className="font-medium text-ink">Read anywhere.</span> E-books open in your browser, and paper copies ship across India.
          </p>
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-muted">{month} selection</p>
        </div>
        <StripeBars className="pt-2" />
      </div>
    </section>
  )
}

function Trending({ books, isLoading, bestSellers }) {
  const scroller = useRef(null)
  const scroll = (dir) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.8, behavior: 'smooth' })
  if (!isLoading && books.length === 0) return null
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <button type="button" onClick={() => scroll(-1)} aria-label="Scroll back"
                className="hidden h-10 w-10 items-center justify-center border border-ink text-ink transition-colors hover:bg-paper-low sm:flex">
          <ArrowRight className="h-4 w-4 rotate-180" />
        </button>
        <h2 className="section-title flex-1 text-center">{bestSellers ? 'Top Trending Books' : "Editors' Picks"}</h2>
        <button type="button" onClick={() => scroll(1)} aria-label="Scroll forward"
                className="hidden h-10 w-10 items-center justify-center bg-ink text-paper transition-colors hover:bg-black sm:flex">
          <ArrowRight />
        </button>
      </div>
      <div ref={scroller} className="no-scrollbar mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto pb-2">
        {isLoading
          ? Array.from({ length: 4 }, (_, i) => <div key={i} className="w-[46%] shrink-0 sm:w-[30%] lg:w-[23%]"><BookCardSkeleton /></div>)
          : books.map((b, i) => (
            <div key={b.id} className="w-[46%] shrink-0 snap-start sm:w-[30%] lg:w-[23%]">
              {bestSellers && i === 0 ? <Spotlight book={b} /> : <BookCard book={b} />}
            </div>
          ))}
      </div>
    </div>
  )
}

/** The best seller of the moment, on a coral panel. */
function Spotlight({ book }) {
  return (
    <Link to={`/book/${book.slug}`} className="group flex h-full flex-col bg-coral-deep p-5 text-white">
      <p className="text-center text-[11px] font-medium uppercase tracking-[0.2em] text-white/80">Bestseller</p>
      <p className="mt-2 line-clamp-2 text-center text-[15px] font-medium">{book.title}</p>
      <p className="text-center text-[13px] text-white/75">By {book.authors?.join(', ')}</p>
      <div className="mx-auto mt-4 w-4/5 transition duration-[250ms] ease-editorial group-hover:-translate-y-1">
        <BookCover title={book.title} author={book.authors?.join(', ')} src={book.coverImageUrl} />
      </div>
      <div className="mt-auto flex items-baseline justify-between pt-4">
        <span className="price text-sm">{formatPrice(book.fromPrice)}</span>
        <span className="text-[13px] underline underline-offset-4">View book</span>
      </div>
    </Link>
  )
}

function BrowseGenres({ categories }) {
  const [active, setActive] = useState(categories[0]?.slug)
  const current = useMemo(() => categories.find((c) => c.slug === active) ?? categories[0], [categories, active])
  const { data, isFetching } = useSearchBooksQuery({ category: current.slug, size: 6 }, { skip: !current })
  return (
    <section className="border-y border-line bg-paper">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.2fr)]">
        <div>
          <h2 className="section-title border-b border-line pb-4">Browse Genres</h2>
          <ul className="no-scrollbar mt-1 flex gap-2 overflow-x-auto lg:block lg:space-y-0" role="tablist" aria-label="Genres">
            {categories.map((c) => (
              <li key={c.id} className="shrink-0 lg:border-b lg:border-line">
                <button type="button" role="tab" aria-selected={c.slug === current.slug} onClick={() => setActive(c.slug)}
                        className={`w-full whitespace-nowrap px-3 py-2.5 text-left text-[13px] font-medium transition-colors lg:px-4 ${
                          c.slug === current.slug ? 'bg-mustard text-mustard-ink' : 'text-muted hover:bg-paper-low hover:text-ink'}`}>
                  {c.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="flex items-center justify-between gap-4">
            <p className="text-[13px] text-muted">Showing titles in <span className="font-medium text-ink">{current.name}</span></p>
            <Link to={`/books?category=${current.slug}`} className="link text-[13px]">View all titles</Link>
          </div>
          <div className={`mt-6 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 ${isFetching ? 'opacity-60' : ''}`}>
            {!data && Array.from({ length: 3 }, (_, i) => <BookCardSkeleton key={i} />)}
            {data?.content.length === 0 && <p className="col-span-full py-10 text-sm text-muted">No books in this genre yet.</p>}
            {data?.content.map((b) => <BookCard key={b.id} book={b} tone="white" />)}
          </div>
        </div>
      </div>
    </section>
  )
}

function EbooksCorner({ books }) {
  return (
    <section className="bg-white">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-16 sm:px-8 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <p className="eyebrow">My Library</p>
          <h2 className="section-title mt-3">E-books, Read Right Here.</h2>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted">
            Buy once and read in your browser on any device. Your page is saved as you go, and every download carries your
            name as a watermark.
          </p>
          <div className="mt-6 flex flex-wrap gap-3 border-y border-line py-5">
            {['Instant access', 'Reading progress sync', 'Free samples'].map((t) => (
              <span key={t} className="bg-mustard-soft px-2.5 py-1 text-[13px] font-medium text-mustard-ink">{t}</span>
            ))}
          </div>
          <Link to="/books?format=EBOOK" className="btn-primary mt-8">Explore e-books</Link>
        </div>
        <div className="grid grid-cols-3 gap-4 sm:gap-5">
          {books.slice(0, 3).map((b, i) => (
            <Link key={b.id} to={`/book/${b.slug}`}
                  className={`group block transition duration-[250ms] ease-editorial hover:-translate-y-1 ${i === 1 ? 'mt-10' : ''}`}>
              <BookCover title={b.title} author={b.authors?.join(', ')} src={b.coverImageUrl} />
              <p className="mt-3 line-clamp-1 text-[13px] font-medium">{b.title}</p>
              <p className="price text-xs text-muted">{formatPrice(b.fromPrice)}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}
