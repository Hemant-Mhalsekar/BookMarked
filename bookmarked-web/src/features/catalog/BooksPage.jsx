import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import BookCard, { BookCardSkeleton } from '../../components/BookCard'
import { Alert } from '../../components/ui'
import { parseApiError } from '../../utils/errors'
import { FORMAT_LABELS } from '../../utils/format'
import { activeFilterCount, readFilters, SORT_OPTIONS, toApiParams, writeFilters } from '../../utils/searchParams'
import { useCategoriesQuery, useSearchBooksQuery } from './catalogApi'

const PRICE_PRESETS = [
  { label: 'Under ₹300', min: '', max: '300' },
  { label: '₹300 – ₹600', min: '300', max: '600' },
  { label: '₹600 – ₹1,000', min: '600', max: '1000' },
  { label: 'Over ₹1,000', min: '1000', max: '' },
]

const RATINGS = [
  { value: '4', label: '4★ & up' },
  { value: '3', label: '3★ & up' },
]

const FORMAT_ICONS = {
  PAPERBACK: 'M6 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6zM6 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2',
  HARDCOVER: 'M5 3h13v18H5zM8 3v18',
  EBOOK: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM10 18h4',
}

const NO_FILTERS = { category: '', format: '', minPrice: '', maxPrice: '', minRating: '', inStock: false }

export default function BooksPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const filters = readFilters(searchParams)
  const { data, isFetching, error } = useSearchBooksQuery(toApiParams(filters))
  const { data: categories = [] } = useCategoriesQuery()
  const [sheetOpen, setSheetOpen] = useState(false)

  /** Changing any filter goes back to page 1. */
  const update = (patch, { keepPage = false } = {}) => {
    const next = { ...filters, ...patch }
    if (!keepPage) next.page = 1
    setSearchParams(writeFilters(next))
  }

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [filters.page])

  useEffect(() => {
    if (!sheetOpen) return undefined
    const esc = (e) => e.key === 'Escape' && setSheetOpen(false)
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [sheetOpen])

  const categoryName = findCategoryName(categories, filters.category)
  const heading = filters.q
    ? `Results for “${filters.q}”`
    : filters.author
      ? `Books by ${filters.author}`
      : categoryName ?? 'All books'
  const count = activeFilterCount(filters)
  const active = activeChips(filters, categoryName)
  const total = data?.totalElements

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="hand">{filters.q || filters.author ? 'here’s what we found' : 'wander the aisles'}</p>
          <h1 className="text-[40px] leading-tight sm:text-[52px]">{heading}</h1>
          {total != null && (
            <p className="mt-1 text-[15px] text-muted">
              {total.toLocaleString('en-IN')} {total === 1 ? 'book' : 'books'} on these shelves
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-secondary lg:hidden" onClick={() => setSheetOpen(true)} aria-haspopup="dialog">
            <FilterIcon />
            Filters{count > 0 && <span className="ml-0.5 rounded-full bg-mustard px-1.5 text-xs font-semibold text-mustard-ink">{count}</span>}
          </button>
          <label className="flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-paper-card pl-4 pr-1 text-sm">
            <span className="hidden text-muted sm:inline">Sort</span>
            <select className="min-h-[40px] cursor-pointer rounded-full bg-transparent pr-2 font-medium focus:outline-none" value={filters.sort}
                    onChange={(e) => update({ sort: e.target.value })} aria-label="Sort books">
              {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
        </div>
      </div>

      {/* Search field for small screens (the navbar search is hidden there) */}
      <form className="mt-5 md:hidden" role="search"
            onSubmit={(e) => { e.preventDefault(); update({ q: new FormData(e.currentTarget).get('q') }) }}>
        <input name="q" type="search" defaultValue={filters.q} aria-label="Search books" className="input rounded-full px-5" placeholder="Search books, authors or ISBN" />
      </form>

      {active.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-2" aria-label="Active filters">
          {active.map((chip) => (
            <button key={chip.key} type="button" onClick={() => update(chip.clear)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-forest px-3.5 text-[13px] font-medium text-paper-card hover:bg-forest-deep">
              {chip.label}
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              <span className="sr-only">Remove filter</span>
            </button>
          ))}
          {active.length > 1 && (
            <button type="button" onClick={() => update(NO_FILTERS)} className="px-2 py-1.5 text-[13px] text-coral-deep underline underline-offset-4">Clear all</button>
          )}
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-[272px_minmax(0,1fr)]">
        <aside aria-label="Filters" className="hidden lg:block">
          <div className="sticky top-24 rounded-xl border border-line bg-paper-card p-5">
            <Filters filters={filters} categories={categories} update={update} />
          </div>
        </aside>

        <section aria-live="polite" aria-busy={isFetching}>
          {error && <Alert type="error">{parseApiError(error).message}</Alert>}
          {!data && !error && (
            <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }, (_, i) => <BookCardSkeleton key={i} />)}
            </div>
          )}
          {data && data.content.length === 0 && (
            <div className="rounded-xl border-2 border-dashed border-line bg-paper-card px-6 py-12 text-center">
              <p className="hand">nothing on this shelf</p>
              <p className="mt-1 font-serif text-2xl">No books match these filters.</p>
              <p className="mt-2 text-sm text-muted">
                Try loosening a filter, <Link to="/discover" className="link">search everywhere</Link> or <Link to="/books" className="link">browse everything</Link>.
              </p>
            </div>
          )}
          {data && data.content.length > 0 && (
            <>
              <div className={`stagger grid grid-cols-2 gap-x-5 gap-y-9 transition-opacity sm:grid-cols-3 xl:grid-cols-4 ${isFetching ? 'opacity-60' : ''}`}>
                {data.content.map((b, i) => (
                  <div key={b.id} className="animate-rise" style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}>
                    <BookCard book={b} />
                  </div>
                ))}
              </div>
              <Pagination page={filters.page} totalPages={data.totalPages} onChange={(p) => update({ page: p }, { keepPage: true })} />
            </>
          )}
        </section>
      </div>

      {sheetOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <button type="button" aria-label="Close filters" className="animate-fade absolute inset-0 h-full w-full cursor-default bg-ink/40" onClick={() => setSheetOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[88vh] animate-rise flex-col rounded-t-2xl bg-paper-card shadow-lg">
            <div className="flex items-center justify-between px-5 pb-2 pt-4">
              <p className="font-serif text-2xl">Filters</p>
              <button type="button" onClick={() => setSheetOpen(false)} aria-label="Close filters" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-paper-low">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
            <div className="overflow-y-auto px-5 pb-4">
              <Filters filters={filters} categories={categories} update={update} />
            </div>
            <div className="flex gap-3 border-t border-line px-5 py-4">
              {count > 0 && <button type="button" className="btn-secondary" onClick={() => update(NO_FILTERS)}>Clear</button>}
              <button type="button" className="btn-primary flex-1" onClick={() => setSheetOpen(false)}>
                {total != null ? `Show ${total.toLocaleString('en-IN')} ${total === 1 ? 'book' : 'books'}` : 'Show books'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const FilterIcon = () => (
  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M4 6h16M7 12h10M10 18h4" />
  </svg>
)

/** The filter groups, shared by the desktop sidebar and the phone sheet. */
function Filters({ filters, categories, update }) {
  const parent = categories.find((c) => c.slug === filters.category || c.children.some((ch) => ch.slug === filters.category))
  const priceKey = `${filters.minPrice}-${filters.maxPrice}`
  return (
    <div className="space-y-7">
      <FilterGroup title="Shelf" hand="pick an aisle">
        <Chip on={!filters.category} onClick={() => update({ category: '' })}>Everything</Chip>
        {categories.map((c) => (
          <Chip key={c.id} on={parent?.id === c.id} onClick={() => update({ category: filters.category === c.slug ? '' : c.slug })}>
            {c.name}
          </Chip>
        ))}
        {parent?.children.length > 0 && (
          <div className="mt-1 w-full animate-rise rounded-lg bg-kraft/60 p-3">
            <p className="mb-2 font-hand text-lg leading-none text-wood-dark">inside {parent.name}</p>
            <div className="flex flex-wrap gap-1.5">
              <Chip small on={filters.category === parent.slug} onClick={() => update({ category: parent.slug })}>All {parent.name}</Chip>
              {parent.children.map((ch) => (
                <Chip small key={ch.id} on={filters.category === ch.slug} onClick={() => update({ category: ch.slug })}>{ch.name}</Chip>
              ))}
            </div>
          </div>
        )}
      </FilterGroup>

      <FilterGroup title="Format">
        <Chip on={!filters.format} onClick={() => update({ format: '' })}>Any</Chip>
        {Object.entries(FORMAT_LABELS).map(([value, label]) => (
          <Chip key={value} on={filters.format === value} onClick={() => update({ format: filters.format === value ? '' : value })}>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d={FORMAT_ICONS[value]} /></svg>
            {label}
          </Chip>
        ))}
      </FilterGroup>

      <FilterGroup title="Price">
        <Chip on={!filters.minPrice && !filters.maxPrice} onClick={() => update({ minPrice: '', maxPrice: '' })}>Any</Chip>
        {PRICE_PRESETS.map((p) => {
          const on = priceKey === `${p.min}-${p.max}`
          return (
            <Chip key={p.label} on={on} onClick={() => update(on ? { minPrice: '', maxPrice: '' } : { minPrice: p.min, maxPrice: p.max })}>
              {p.label}
            </Chip>
          )
        })}
      </FilterGroup>

      <FilterGroup title="Rating">
        <Chip on={!filters.minRating} onClick={() => update({ minRating: '' })}>Any</Chip>
        {RATINGS.map((r) => (
          <Chip key={r.value} on={filters.minRating === r.value} onClick={() => update({ minRating: filters.minRating === r.value ? '' : r.value })}>
            <span className="text-mustard" aria-hidden="true">★</span>
            {r.value} & up
            <span className="sr-only"> stars</span>
          </Chip>
        ))}
      </FilterGroup>

      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-forest-soft/60 px-4 py-3">
        <span>
          <span className="block text-sm font-semibold">Available now</span>
          <span className="block text-xs text-muted">Hide books that are out of stock</span>
        </span>
        <span className="relative inline-flex">
          <input type="checkbox" role="switch" className="peer sr-only" checked={filters.inStock}
                 onChange={(e) => update({ inStock: e.target.checked })} />
          <span className="h-7 w-12 rounded-full bg-line transition-colors peer-checked:bg-forest peer-focus-visible:ring-2 peer-focus-visible:ring-coral" aria-hidden="true" />
          <span className="absolute left-1 top-1 h-5 w-5 rounded-full bg-paper-card shadow-md transition-transform peer-checked:translate-x-5" aria-hidden="true" />
        </span>
      </label>
    </div>
  )
}

/** The removable "Fiction ×" chips above the results. */
function activeChips(filters, categoryName) {
  const chips = []
  if (filters.category) chips.push({ key: 'category', label: categoryName ?? filters.category, clear: { category: '' } })
  if (filters.format) chips.push({ key: 'format', label: FORMAT_LABELS[filters.format] ?? filters.format, clear: { format: '' } })
  if (filters.minPrice || filters.maxPrice) {
    const preset = PRICE_PRESETS.find((p) => p.min === filters.minPrice && p.max === filters.maxPrice)
    const label = preset?.label ?? (filters.minPrice && filters.maxPrice ? `₹${filters.minPrice} – ₹${filters.maxPrice}` : filters.minPrice ? `Over ₹${filters.minPrice}` : `Under ₹${filters.maxPrice}`)
    chips.push({ key: 'price', label, clear: { minPrice: '', maxPrice: '' } })
  }
  if (filters.minRating) chips.push({ key: 'rating', label: `${filters.minRating}★ & up`, clear: { minRating: '' } })
  if (filters.inStock) chips.push({ key: 'stock', label: 'Available now', clear: { inStock: false } })
  return chips
}

function findCategoryName(tree, slug) {
  if (!slug) return null
  for (const c of tree) {
    if (c.slug === slug) return c.name
    const child = c.children.find((ch) => ch.slug === slug)
    if (child) return child.name
  }
  return null
}

function FilterGroup({ title, hand, children }) {
  return (
    <fieldset>
      <legend className="mb-3 flex w-full items-baseline gap-2">
        <span className="font-serif text-xl">{title}</span>
        {hand && <span className="font-hand text-lg text-wood">{hand}</span>}
      </legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  )
}

function Chip({ on, onClick, small = false, children }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] font-medium transition-colors ${
              small ? 'min-h-[34px] px-3 text-[13px]' : 'min-h-[40px] px-3.5 text-sm'} ${
              on ? 'border-forest bg-forest text-paper-card' : 'border-line bg-paper hover:border-forest/60 hover:bg-paper-low'}`}>
      {children}
    </button>
  )
}

export function Pagination({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null
  const pages = []
  for (let p = Math.max(1, page - 2); p <= Math.min(totalPages, page + 2); p++) pages.push(p)
  return (
    <nav className="mt-12 flex flex-wrap items-center justify-center gap-1.5" aria-label="Pagination">
      <button type="button" className="btn-secondary px-4" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        ← Previous
      </button>
      {pages.map((p) => (
        <button
          key={p}
          type="button"
          aria-current={p === page ? 'page' : undefined}
          onClick={() => onChange(p)}
          className={`btn h-11 w-11 px-0 ${p === page ? 'bg-forest text-paper-card' : 'text-ink hover:bg-paper-low'}`}
        >
          {p}
        </button>
      ))}
      <button type="button" className="btn-secondary px-4" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Next →
      </button>
    </nav>
  )
}
