import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import BookCard from '../components/BookCard'
import BookCover from '../components/BookCover'
import BookmarkButton from '../components/BookmarkButton'
import FlipBook from '../components/FlipBook'
import PromoBanners from '../components/PromoBanners'
import Shelf from '../components/Shelf'
import { BRAND } from '../brand'
import { selectUser } from '../features/auth/authSlice'
import { useCategoriesQuery, useHomeQuery } from '../features/catalog/catalogApi'
import { useRecentBooks } from '../features/catalog/recentlyViewed'
import { useLibraryItemsQuery, useUpdateLibraryItemMutation } from '../features/library/collectionApi'
import { formatPrice } from '../utils/format'

export default function HomePage() {
  const user = useSelector(selectUser)
  const customer = !!user && user.accountType !== 'STAFF'
  const { data: home, isLoading } = useHomeQuery()
  const { data: categories = [] } = useCategoriesQuery()
  const recent = useRecentBooks()
  const pick = home?.featured?.[0] ?? home?.topRated?.[0]

  return (
    <div>
      <Hero user={user} />
      {home?.banners?.length > 0 && <PromoBanners banners={home.banners} />}
      <MoodShelves home={home} isLoading={isLoading} />
      {pick && <FrontTable book={pick} />}
      <ReadingCorner user={user} customer={customer} />
      {categories.length > 0 && <Genres categories={categories} />}
      {recent?.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-8">
          <p className="hand">where were we?</p>
          <h2 className="section-title">Pick up where you left off</h2>
          <Shelf align="start" className="mt-6" label="Recently viewed">
            {recent.slice(0, 8).map((b) => (
              <div key={b.id} role="listitem" className="w-36 shrink-0 snap-start sm:w-40"><BookCard book={b} /></div>
            ))}
          </Shelf>
        </section>
      )}
      <Corners />
    </div>
  )
}

/* ---------------------------------------------------------------- hero */

function Hero({ user }) {
  const [lampOn, setLampOn] = useState(true)
  return (
    <section className="mx-auto flex max-w-7xl flex-wrap items-center gap-10 px-4 pb-14 pt-10 sm:px-8 md:gap-14 md:pb-20 md:pt-16">
      <div className="min-w-0 flex-[1_1_380px]">
        <p className="hand inline-block -rotate-2 text-3xl">open late, kettle&rsquo;s on</p>
        <h1 className="mt-3 text-[44px] leading-[1.03] sm:text-6xl lg:text-[68px]">
          Books worth <em className="text-forest">coming back</em> to.
        </h1>
        <p className="mt-6 max-w-md text-[17px] leading-relaxed text-muted">
          A small, well-loved shop for paperbacks, hardcovers and e-books, and a shelf of your own for every book you
          read, wherever you found it.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="#moods" className="btn-primary px-6 text-[15px]">Find something to read</a>
          <Link to="/discover/scan" className="btn-secondary px-6 text-[15px]">
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M8 8v8M11 8v8M14 8v8M17 8v8" />
            </svg>
            Scan a book you own
          </Link>
        </div>
        {!user && <p className="mt-5 text-sm text-muted">New here? <Link to="/signup" className="link">Make a free account</Link> to start your shelves.</p>}
      </div>

      <div className={`relative h-[300px] min-w-0 flex-[1_1_420px] overflow-hidden rounded-[150px_150px_12px_12px] transition-colors duration-700 sm:h-[440px] sm:rounded-[220px_220px_12px_12px] ${lampOn ? 'bg-kraft' : 'bg-[#2C2B36]'}`}>
        <div aria-hidden="true">
          <div className="absolute left-1/2 top-0 h-[120px] w-[130px] -translate-x-1/2">
            <div className="h-full w-full origin-top animate-sway">
              <div className="absolute left-16 top-0 h-[70px] w-0.5 bg-wood-dark" />
              <div className="absolute left-2.5 top-[66px] h-11 w-[110px] rounded-[60px_60px_6px_6px] bg-coral" />
              <div className={`absolute left-[50px] top-[104px] h-3.5 w-[30px] rounded-b-[20px] transition-all duration-500 ${lampOn ? 'bg-[#FFE9A8] shadow-[0_0_26px_10px_rgba(255,214,130,.8)]' : 'bg-[#7A7466]'}`} />
            </div>
          </div>
          <div className={`absolute left-1/2 top-[90px] h-[300px] w-[460px] -translate-x-1/2 bg-[radial-gradient(ellipse_at_top,rgba(255,214,130,.6),rgba(255,214,130,0)_70%)] transition-opacity duration-700 ${lampOn ? 'animate-glow opacity-100' : 'opacity-0'}`} />
          <div className="absolute bottom-[96px] left-6 right-6 flex origin-bottom-left scale-[.8] items-end gap-1.5 sm:bottom-[120px] sm:left-12 sm:right-12 sm:scale-100">
            {[['#2F4A3A', 34, 170], ['#E3A92B', 26, 150], ['#6B2D4F', 40, 186], ['#C2562F', 30, 140], ['#FBF7EF', 36, 176]].map(([bg, w, h]) => (
              <div key={bg} className={`rounded-t-[3px] transition-transform duration-300 hover:-translate-y-4 ${bg === '#FBF7EF' ? 'border-2 border-b-0 border-ink' : ''}`}
                   style={{ width: w, height: h, background: bg }} />
            ))}
            <div className="ml-1 h-40 w-[30px] origin-bottom-left rotate-[9deg] rounded-t-[3px] bg-sage" />
            <span className="flex-1" />
            <span className="relative block h-[58px] w-16 rounded-[4px_4px_16px_16px] bg-paper-card">
              <span className="absolute -top-[22px] left-[18px] block h-5 w-2 animate-steam rounded-full bg-white/70" />
              <span className="absolute -top-[22px] left-[34px] block h-5 w-2 animate-steam rounded-full bg-white/70 [animation-delay:1.2s]" />
              <span className="absolute -right-4 top-3 block h-6 w-[18px] rounded-r-xl border-[5px] border-l-0 border-paper-card" />
            </span>
          </div>
          <div className="plank absolute bottom-[74px] left-6 right-6 sm:bottom-[98px]" />
          <div className={`absolute inset-x-0 bottom-0 h-[54px] transition-colors duration-700 sm:h-[70px] ${lampOn ? 'bg-[#DCC9AB]' : 'bg-[#22212A]'}`} />
        </div>
        <button type="button" onClick={() => setLampOn((on) => !on)} aria-pressed={!lampOn}
                className="absolute bottom-3 right-3 flex min-h-[44px] items-center gap-2 rounded-full bg-paper-card px-4 text-[13px] font-medium shadow-md sm:bottom-[18px] sm:right-[18px]">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z" />
          </svg>
          {lampOn ? 'Dim the lamp' : 'Switch the lamp on'}
        </button>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- moods */

function moodsFrom(home) {
  if (!home) return []
  return [
    { id: 'loved', label: "Readers' favourites", blurb: 'The books our readers rate highest. A safe bet for a quiet evening.', books: home.topRated, link: '/books?sort=rating&minRating=4' },
    { id: 'new', label: 'Just arrived', blurb: 'Fresh off the delivery van and still smelling of ink.', books: home.newArrivals, link: '/books?sort=newest' },
    { id: 'tonight', label: 'Read tonight', blurb: 'E-books you can open in your browser a minute from now.', books: home.ebooks, link: '/books?format=EBOOK' },
    { id: 'picks', label: 'From the front table', blurb: 'Hand-picked by the people who run the shop.', books: home.featured, link: '/books' },
    { id: 'popular', label: 'Flying off the shelf', blurb: 'What everyone else is carrying home this month.', books: home.bestSellers?.length >= 3 ? home.bestSellers : [], link: '/books' },
  ].filter((m) => m.books?.length > 0)
}

function MoodShelves({ home, isLoading }) {
  const moods = useMemo(() => moodsFrom(home), [home])
  const [moodId, setMoodId] = useState(null)
  const [turned, setTurned] = useState(null)
  const [pick, setPick] = useState(null)
  const [rolls, setRolls] = useState(0)
  const mood = moods.find((m) => m.id === moodId) ?? moods[0]
  const everyBook = useMemo(() => {
    const seen = new Map()
    moods.forEach((m) => m.books.forEach((b) => seen.set(b.id, b)))
    return [...seen.values()]
  }, [moods])

  const surprise = () => {
    const others = everyBook.filter((b) => b.id !== pick?.id)
    if (others.length === 0) return
    setPick(others[Math.floor(Math.random() * others.length)])
    setRolls((n) => n + 1)
  }

  if (!isLoading && moods.length === 0) return null
  return (
    <section id="moods" className="reveal scroll-mt-20 border-y border-line bg-paper-card">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-8 sm:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="hand">no wrong answers</p>
            <h2 className="section-title">What are you in the mood for?</h2>
          </div>
          {everyBook.length > 1 && (
            <button type="button" onClick={surprise} className="btn-accent">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="4" />
                <circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" />
              </svg>
              Surprise me
            </button>
          )}
        </div>

        <div className="no-scrollbar -mx-4 mt-6 flex gap-2.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Moods">
          {moods.map((m) => (
            <button key={m.id} type="button" aria-pressed={m.id === mood?.id}
                    onClick={() => { setMoodId(m.id); setTurned(null) }}
                    className={`chip ${m.id === mood?.id ? 'chip-on' : ''}`}>
              {m.label}
            </button>
          ))}
        </div>
        {mood && (
          <p className="mt-5 max-w-2xl text-[15px] text-muted">
            {mood.blurb} <span className="font-hand text-xl text-wood">tap a book to turn it over</span>
          </p>
        )}

        {pick && <SurprisePick key={rolls} book={pick} onAgain={surprise} onClose={() => setPick(null)} />}

        {isLoading && !mood ? (
          <div className="skeleton mt-10 h-72 rounded-lg" aria-hidden="true" />
        ) : mood && (
          <>
            <Shelf className="mt-8" label={mood.label} key={mood.id}>
              {mood.books.slice(0, 10).map((b, i) => (
                <FlipBook key={b.id} book={b} turned={turned === b.id}
                          onTurn={() => setTurned((t) => (t === b.id ? null : b.id))}
                          style={{ animationDelay: `${i * 60}ms` }} />
              ))}
            </Shelf>
            <Link to={mood.link} className="link mt-8 inline-block text-sm">See the whole shelf →</Link>
          </>
        )}
      </div>
    </section>
  )
}

function SurprisePick({ book, onAgain, onClose }) {
  const author = book.authors?.join(', ')
  return (
    <div className="relative mt-8 flex animate-pop flex-wrap items-center gap-7 overflow-hidden rounded-xl bg-forest p-6 text-paper-card sm:p-8" role="region" aria-label="Surprise pick" aria-live="polite">
      <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(227,169,43,.45),transparent_70%)]" aria-hidden="true" />
      <Link to={`/book/${book.slug}`} className="w-32 shrink-0 -rotate-3 transition hover:rotate-0 sm:w-40">
        <BookCover title={book.title} author={author} src={book.coverImageUrl} />
      </Link>
      <div className="relative min-w-0 flex-[1_1_240px]">
        <p className="font-hand text-3xl text-mustard">tonight, try…</p>
        <h3 className="mt-1 font-serif text-3xl font-medium leading-tight sm:text-4xl">{book.title}</h3>
        {author && <p className="mt-1 text-[15px] text-[#D7DDD0]">By {author}</p>}
        <p className="mt-3 text-sm text-[#D7DDD0]">
          {book.ratingCount > 0 ? `Rated ${Number(book.avgRating).toFixed(1)} by ${book.ratingCount} readers · ` : ''}from <span className="price text-paper-card">{formatPrice(book.fromPrice)}</span>
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <Link to={`/book/${book.slug}`} className="btn-accent">View the book</Link>
          <button type="button" onClick={onAgain} className="btn border-[1.5px] border-paper-card text-paper-card hover:bg-white/10">Roll again</button>
          <button type="button" onClick={onClose} className="px-2 py-2 text-[13px] text-[#D7DDD0] underline underline-offset-4">Close</button>
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- front table */

function FrontTable({ book }) {
  const author = book.authors?.join(', ')
  return (
    <section className="reveal mx-auto flex max-w-7xl flex-wrap items-center gap-12 px-4 py-16 sm:px-8 sm:py-24 lg:gap-16">
      <div className="relative mx-auto w-56 flex-none sm:w-72">
        <div className="absolute inset-0 translate-x-5 translate-y-5 rounded-md bg-mustard" aria-hidden="true" />
        <Link to={`/book/${book.slug}`} className="relative block transition hover:-translate-y-1">
          <BookCover title={book.title} author={author} src={book.coverImageUrl} className="shadow-lift" />
        </Link>
      </div>
      <div className="min-w-0 flex-[1_1_360px]">
        <p className="eyebrow">From the front table</p>
        <h2 className="mt-3 font-serif text-4xl font-medium leading-tight sm:text-[46px]">{book.title}</h2>
        {author && <p className="mt-2 text-base text-muted">By {author}</p>}
        <div className="relative mt-7 max-w-md -rotate-1 bg-[#FFF8E6] px-6 pb-5 pt-6 shadow-lg">
          <span className="absolute -top-3 left-[40%] h-6 w-24 rotate-3 bg-sage/75" aria-hidden="true" />
          <p className="font-hand text-[26px] leading-snug text-[#3A2E24]">
            {book.ratingCount > 0
              ? `${book.ratingCount} ${book.ratingCount === 1 ? 'reader has' : 'readers have'} rated this ${Number(book.avgRating).toFixed(1)} out of 5.`
              : 'New on our front table. Be the first to tell us what you think.'}
          </p>
          <p className="mt-2 font-hand text-xl text-coral">— the BookMarked counter</p>
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <span className="price text-2xl">{formatPrice(book.fromPrice)}</span>
          {book.discountPercent > 0 && <span className="text-sm text-muted line-through">{formatPrice(book.mrp)}</span>}
          <Link to={`/book/${book.slug}`} className="btn-primary">View the book</Link>
          <BookmarkButton bookId={book.id} title={book.title} variant="button" />
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- reading corner */

function ReadingCorner({ user, customer }) {
  const { data: reading = [] } = useLibraryItemsQuery({ status: 'READING' }, { skip: !customer })
  return (
    <section className="reveal bg-forest text-paper">
      <div className="mx-auto flex max-w-7xl flex-wrap gap-10 px-4 py-16 sm:px-8 sm:py-20">
        <div className="flex-[1_1_300px]">
          <p className="font-hand text-3xl text-mustard">{user ? `welcome back, ${user.fullName.split(' ')[0]}` : 'your own shelves'}</p>
          <h2 className="mt-1 font-serif text-4xl font-medium leading-tight sm:text-[44px]">Your reading corner</h2>
          <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-[#D7DDD0]">
            {customer
              ? 'Read a little tonight? Log it here and watch the ribbon move.'
              : 'Keep every book you own, are reading or want to read in one place, even the ones you bought somewhere else.'}
          </p>
          <Link to={customer ? '/library' : '/signup'} className="btn-accent mt-6">
            {customer ? 'Open my shelves' : 'Start my shelves'}
          </Link>
        </div>
        <div className="stagger grid min-w-0 flex-[2_1_520px] grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
          {customer && reading.slice(0, 4).map((item) => <ReadingCard key={item.id} item={item} />)}
          {(!customer || reading.length === 0) && (
            <div className="flex flex-col justify-center rounded-xl border-2 border-dashed border-white/25 p-7">
              <p className="font-hand text-2xl text-mustard">nothing on the go?</p>
              <p className="mt-1 text-[15px] text-[#D7DDD0]">Scan the barcode of the book on your bedside table and it lands here.</p>
              <Link to="/discover/scan" className="mt-4 self-start text-sm font-semibold text-paper-card underline underline-offset-4">Scan a book →</Link>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function ReadingCard({ item }) {
  const [update, { isLoading }] = useUpdateLibraryItemMutation()
  const w = item.work
  const pct = item.progressPercent ?? 0
  const authors = w.authors.join(', ')
  return (
    <div className="relative flex gap-4 rounded-xl bg-paper-card p-5 text-ink">
      <div className="w-[70px] shrink-0"><BookCover title={w.title} author={authors} src={w.coverUrl} compact /></div>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 pr-6 font-serif text-xl leading-tight">{w.title}</p>
        <p className="mt-0.5 line-clamp-1 text-[13px] text-muted">{authors}</p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div className="h-full rounded-full bg-coral transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1.5 text-[13px] text-muted">{pct}% read</p>
        <button type="button" disabled={isLoading} onClick={() => update({ id: item.id, progressPercent: Math.min(100, pct + 10) })}
                className="mt-3 min-h-[40px] rounded-full border-[1.5px] border-line bg-paper px-3.5 text-[13px] font-semibold text-forest hover:border-forest">
          + I read a bit more
        </button>
      </div>
      <span className="absolute right-5 top-0 w-4 bg-coral transition-[height] duration-500 [clip-path:polygon(0_0,100%_0,100%_100%,50%_78%,0_100%)]"
            style={{ height: 20 + pct * 0.5 }} aria-hidden="true" />
    </div>
  )
}

/* ---------------------------------------------------------------- genres and corners */

function Genres({ categories }) {
  return (
    <section className="reveal mx-auto max-w-7xl px-4 pt-16 sm:px-8 sm:pt-20">
      <p className="hand">wander the aisles</p>
      <h2 className="section-title">Browse by shelf</h2>
      <ul className="mt-6 flex flex-wrap gap-2.5">
        {categories.map((c) => (
          <li key={c.slug}><Link to={`/books?category=${encodeURIComponent(c.slug)}`} className="chip">{c.name}</Link></li>
        ))}
      </ul>
    </section>
  )
}

function Corners() {
  const tiles = [
    { to: '/books?format=EBOOK', bg: 'bg-blush', hand: 'tonight, in bed', handColour: 'text-coral-deep', title: 'E-books you can open in your browser', text: 'No app, no download. Free samples on most.' },
    { to: '/discover/scan', bg: 'bg-forest-soft', hand: 'your shelves at home', handColour: 'text-forest', title: 'Scan the books you already own', text: 'Point your camera at a barcode. Done.' },
    { to: '/bookmarks', bg: 'bg-mustard-soft', hand: 'for later', handColour: 'text-wood-dark', title: `${BRAND.wishlist}: we'll keep them warm`, text: 'Your wishlist, saved across devices.' },
  ]
  return (
    <section className="reveal mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 pt-16 sm:grid-cols-2 sm:px-8 sm:pt-20 lg:grid-cols-3">
      {tiles.map((t) => (
        <Link key={t.to} to={t.to}
              className={`group flex min-h-[210px] flex-col justify-between rounded-xl p-7 transition duration-300 hover:-translate-y-1.5 hover:-rotate-[.6deg] ${t.bg}`}>
          <span className={`font-hand text-2xl ${t.handColour}`}>{t.hand}</span>
          <span>
            <span className="block font-serif text-[28px] leading-tight">{t.title}</span>
            <span className="mt-2 block text-sm text-muted">{t.text}</span>
          </span>
        </Link>
      ))}
    </section>
  )
}
