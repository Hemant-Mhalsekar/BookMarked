import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import BookCover from '../../components/BookCover'
import { Alert, Spinner } from '../../components/ui'
import { coverColours } from '../../utils/coverColours'
import { parseApiError } from '../../utils/errors'
import BookPanel from './BookPanel'
import ManualBookForm from './ManualBookForm'
import { OWNERSHIP_LABELS, STATUS_LABELS, useLibraryItemsQuery, useMarkLibrarySeenMutation } from './collectionApi'
import { finishedIn, readGoal, saveGoal } from './readingGoal'

const SHELVES = [
  { key: 'reading', name: 'Currently reading', note: 'bookmark in, kettle on', statuses: ['READING'] },
  { key: 'want', name: 'To read', note: 'the to-be-read pile', statuses: ['WANT_TO_READ', 'UNREAD'] },
  { key: 'skipped', name: 'Set aside', note: 'maybe another time', statuses: ['SKIPPED'], hideEmpty: true },
  { key: 'done', name: 'Finished', note: 'the good ones stay', statuses: ['COMPLETED'] },
]

const COPIES = [
  { key: 'all', label: 'All books' },
  { key: 'owned', label: 'Owned', test: (o) => o !== 'NONE' },
  { key: 'physical', label: 'Paper', test: (o) => o === 'PHYSICAL' || o === 'BOTH' },
  { key: 'digital', label: 'E-books', test: (o) => o === 'DIGITAL' || o === 'BOTH' },
]

function badgeOf(item) {
  if (item.newlyAdded) return 'new'
  if (item.status === 'READING') return `${item.progressPercent ?? 0}%`
  if (item.status === 'COMPLETED') return item.rating ? `★${item.rating}` : null
  return item.ownership !== 'NONE' ? 'owned' : null
}

function stickerTone(item) {
  if (item.newlyAdded) return 'animate-pulse bg-coral-deep text-paper-card uppercase tracking-wide'
  return item.status === 'READING' ? 'bg-mustard text-ink' : 'bg-paper-card text-ink'
}

/** /library "My books": your shelves of every book you track, bought here or not. */
export default function MyBooks() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'covers' ? 'covers' : 'shelves'
  const copy = COPIES.find((c) => c.key === params.get('copy')) ?? COPIES[0]
  const [q, setQ] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [goal, setGoal] = useState(readGoal)
  // "type it in" form, also opened from Discover and Scan with ?add=manual&title=…
  const manualOpen = params.get('add') === 'manual'
  const { data: items, isLoading, error } = useLibraryItemsQuery({})

  const set = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    setParams(next, { replace: true })
  }

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (items ?? []).filter((i) =>
      (!copy.test || copy.test(i.ownership)) &&
      (!term || `${i.work.title} ${i.work.authors.join(' ')}`.toLowerCase().includes(term)))
  }, [items, q, copy])

  const selected = items?.find((i) => i.id === selectedId)
    ?? items?.find((i) => i.status === 'READING') ?? items?.[0]

  useEffect(() => {
    if (!sheetOpen) return undefined
    const esc = (e) => e.key === 'Escape' && setSheetOpen(false)
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [sheetOpen])

  const choose = (id) => {
    setSelectedId(id)
    setSheetOpen(true)
  }
  const changeGoal = (n) => {
    const next = Math.min(999, Math.max(1, n))
    setGoal(next)
    saveGoal(next)
  }

  if (isLoading) return <p className="mt-10 flex items-center gap-2 text-muted"><Spinner /> Loading your shelves…</p>
  if (error) return <Alert type="error">{parseApiError(error).message}</Alert>
  const openManual = () => set({ add: 'manual' })
  const manualForm = manualOpen && (
    <ManualBookForm initialTitle={params.get('title') ?? ''} onClose={() => set({ add: null, title: null })}
                    onDone={(item) => { set({ add: null, title: null }); setSelectedId(item.id); setSheetOpen(true) }} />
  )
  if (!items?.length) return <><EmptyShelves onTypeIn={openManual} />{manualForm}</>

  const year = new Date().getFullYear()
  const finished = finishedIn(items, year)
  const owned = items.filter((i) => i.ownership !== 'NONE').length

  const fresh = items.filter((i) => i.newlyAdded)

  return (
    <div>
      {fresh.length > 0 && <NewArrivals items={fresh} onOpen={choose} />}
      <div className="flex flex-wrap items-center justify-between gap-6">
        <dl className="grid flex-[1_1_300px] grid-cols-2 gap-4 sm:flex sm:gap-9">
          {[
            [items.length, 'on your shelves'],
            [items.filter((i) => i.status === 'READING').length, 'reading now'],
            [items.filter((i) => i.status === 'COMPLETED').length, 'finished'],
            [owned, 'you own'],
          ].map(([n, label]) => (
            <div key={label}>
              <dt className="sr-only">{label}</dt>
              <dd className="font-serif text-4xl leading-none">{n}</dd>
              <dd className="mt-1 text-[13px] text-muted" aria-hidden="true">{label}</dd>
            </div>
          ))}
        </dl>
        <GoalRing done={finished.length} goal={goal} year={year} onChange={changeGoal} />
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-2.5">
        <label className="flex min-h-[44px] max-w-xs flex-[1_1_220px] items-center gap-2 rounded-full border border-line bg-paper-card px-4 text-muted">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <span className="sr-only">Find a book on your shelves</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find on my shelves"
                 className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted/80" />
        </label>
        <div role="group" aria-label="View" className="flex rounded-full bg-kraft p-1">
          {[['shelves', 'Shelves'], ['covers', 'Covers']].map(([key, label]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => set({ view: key === 'shelves' ? null : key })}
                    className={`min-h-[36px] rounded-full px-4 text-[13px] font-medium ${view === key ? 'bg-paper-card shadow-md' : ''}`}>
              {label}
            </button>
          ))}
        </div>
        <span className="flex-1" />
        <button type="button" onClick={openManual} className="btn-secondary">Type one in</button>
        <Link to="/discover/scan" className="btn bg-coral-deep text-paper-card hover:bg-[#8a2f15]">+ Add a book</Link>
      </div>
      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label="Which copies">
        {COPIES.map((c) => (
          <button key={c.key} type="button" aria-pressed={c.key === copy.key} onClick={() => set({ copy: c.key === 'all' ? null : c.key })}
                  className={`chip min-h-[38px] text-[13px] ${c.key === copy.key ? 'chip-on' : ''}`}>
            {c.label}
          </button>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap items-start gap-9">
        <div className="min-w-0 flex-[999_1_560px] space-y-10">
          {visible.length === 0 && (
            <p className="rounded-xl border-2 border-dashed border-line px-6 py-10 text-center font-hand text-2xl text-wood">
              nothing on these shelves{q && <> matching &ldquo;{q}&rdquo;</>}
            </p>
          )}
          {visible.length > 0 && view === 'shelves' && SHELVES.map((shelf) => {
            const books = visible.filter((i) => shelf.statuses.includes(i.status))
            if (shelf.hideEmpty && books.length === 0) return null
            return <ShelfRow key={shelf.key} shelf={shelf} books={books} selectedId={selected?.id} onChoose={choose} />
          })}
          {visible.length > 0 && view === 'covers' && (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-x-4 gap-y-7 sm:grid-cols-[repeat(auto-fill,minmax(140px,1fr))]">
              {visible.map((item, n) => (
                <li key={item.id} className="animate-rise" style={{ animationDelay: `${Math.min(n, 12) * 40}ms` }}>
                  <CoverTile item={item} selected={item.id === selected?.id} onChoose={() => choose(item.id)} />
                </li>
              ))}
            </ul>
          )}
          <FinishedPile items={finished} year={year} />
        </div>

        {/* desktop: beside the shelves; phones: a sheet from the bottom once you tap a book */}
        {selected && (
          <aside aria-label="Book details"
                 className="sticky top-24 hidden min-w-0 flex-[1_1_320px] rounded-xl border border-line bg-paper-card p-6 shadow-lg lg:block">
            <BookPanel item={selected} onRemoved={() => setSelectedId(null)} />
          </aside>
        )}
      </div>

      {selected && sheetOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={selected.work.title}>
          <button type="button" aria-label="Close" className="animate-fade absolute inset-0 h-full w-full cursor-default bg-ink/40" onClick={() => setSheetOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85vh] animate-rise overflow-y-auto rounded-t-2xl bg-paper-card px-5 pb-8 pt-3 shadow-lg">
            <div className="mx-auto mb-4 h-1.5 w-11 rounded-full bg-line" aria-hidden="true" />
            <BookPanel item={selected} onClose={() => setSheetOpen(false)} onRemoved={() => { setSheetOpen(false); setSelectedId(null) }} />
          </div>
        </div>
      )}
      {manualForm}
    </div>
  )
}

/** "New book added": what your latest orders put on your shelves, until you say "Got it". */
function NewArrivals({ items, onOpen }) {
  const [seen, { isLoading }] = useMarkLibrarySeenMutation()
  const names = items.slice(0, 3).map((i) => i.work.title)
  return (
    <section aria-label="New books on your shelves" role="status"
             className="relative mb-8 flex animate-pop flex-wrap items-center gap-5 overflow-hidden rounded-xl bg-coral-deep p-5 text-paper-card sm:p-6">
      <span className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(227,169,43,.55),transparent_70%)]" aria-hidden="true" />
      <div className="flex shrink-0 items-end gap-1" aria-hidden="true">
        {items.slice(0, 3).map((i) => {
          const { bg, light } = coverColours(i.work.title)
          return <span key={i.id} className={`h-16 w-5 animate-drop rounded-t-[3px] ${light ? 'border-2 border-b-0 border-ink' : ''}`} style={{ background: bg }} />
        })}
      </div>
      <div className="relative min-w-0 flex-[1_1_240px]">
        <p className="font-hand text-2xl leading-none text-mustard-soft">fresh from your orders</p>
        <p className="mt-1 font-serif text-2xl leading-tight">
          {items.length === 1 ? 'New book added to your shelves' : `${items.length} new books added to your shelves`}
        </p>
        <p className="mt-1 text-sm text-paper-card/85">
          {names.join(', ')}{items.length > 3 ? ` and ${items.length - 3} more` : ''}
        </p>
      </div>
      <div className="relative flex flex-wrap gap-2">
        <button type="button" onClick={() => onOpen(items[0].id)} className="btn bg-paper-card text-ink hover:bg-paper">
          Take a look
        </button>
        <button type="button" onClick={() => seen()} disabled={isLoading} className="btn border-[1.5px] border-paper-card text-paper-card hover:bg-white/10">
          Got it
        </button>
      </div>
    </section>
  )
}

function ShelfRow({ shelf, books, selectedId, onChoose }) {
  return (
    <section aria-labelledby={`shelf-${shelf.key}`}>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 id={`shelf-${shelf.key}`} className="font-serif text-2xl font-medium sm:text-[28px]">{shelf.name}</h2>
        <span className="font-hand text-[22px] text-wood">{shelf.note}</span>
      </div>
      <div className="no-scrollbar mt-3 flex min-h-[230px] items-end gap-2 overflow-x-auto rounded-t-lg bg-kraft px-4 pt-7 shadow-[inset_0_18px_24px_-18px_rgba(60,35,15,.35)] sm:px-7">
        {books.map((item) => <Spine key={item.id} item={item} selected={item.id === selectedId} onChoose={() => onChoose(item.id)} />)}
        {books.length === 0 && <p className="mb-8 self-center font-hand text-2xl text-wood">nothing here yet</p>}
        <span className="min-w-4 flex-1" />
        <span className="relative mb-0 h-20 w-14 shrink-0 rounded-[40%_40%_6px_6px] bg-sage" aria-hidden="true">
          <span className="absolute -top-7 left-2.5 h-10 w-9 rotate-45 rounded-[50%_50%_0_50%] bg-[#5E7F5A]" />
        </span>
      </div>
      <div className="plank rounded-t-none" aria-hidden="true" />
    </section>
  )
}

function Spine({ item, selected, onChoose }) {
  const w = item.work
  const { bg, fg, light } = coverColours(w.title)
  const seed = w.title.length + (w.authors[0]?.length ?? 0)
  const width = 40 + (seed % 5) * 4
  const height = 168 + (seed % 6) * 8
  const badge = badgeOf(item)
  return (
    <button type="button" onClick={onChoose} aria-pressed={selected}
            aria-label={`${w.title}${w.authors.length ? ` by ${w.authors.join(', ')}` : ''}, ${STATUS_LABELS[item.status]}`}
            className={`relative flex shrink-0 flex-col items-center justify-start rounded-t-[3px] pb-3.5 pt-5 transition-transform duration-300 ease-editorial hover:-translate-y-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral ${light ? 'border-2 border-b-0 border-ink' : ''} ${selected ? '-translate-y-3.5 shadow-[0_0_0_3px_#EADBC3,0_0_0_6px_#C2562F]' : 'shadow-[inset_4px_0_0_rgba(255,255,255,.12),inset_-4px_0_0_rgba(0,0,0,.15)]'}`}
            style={{ width, height, background: bg, color: fg }}>
      {badge && (
        <span className={`absolute -top-3 left-1/2 -translate-x-1/2 -rotate-6 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-md ${stickerTone(item)}`}>
          {badge}
        </span>
      )}
      <span className="max-h-[calc(100%-8px)] overflow-hidden text-ellipsis whitespace-nowrap font-serif text-base [transform:rotate(180deg)] [writing-mode:vertical-rl]">{w.title}</span>
    </button>
  )
}

function CoverTile({ item, selected, onChoose }) {
  const w = item.work
  const badge = badgeOf(item)
  return (
    <button type="button" onClick={onChoose} aria-pressed={selected}
            className="group block w-full text-left focus-visible:outline-none">
      <span className={`relative block rounded-[3px_6px_6px_3px] transition duration-300 group-hover:-translate-y-1.5 group-hover:-rotate-1 group-focus-visible:ring-2 group-focus-visible:ring-coral ${selected ? 'ring-[3px] ring-coral ring-offset-[3px] ring-offset-paper' : ''}`}>
        <BookCover title={w.title} author={w.authors.join(', ')} src={w.coverUrl} />
        {badge && (
          <span className={`absolute -right-2 -top-2 rotate-6 rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-md ${stickerTone(item)}`}>{badge}</span>
        )}
      </span>
      <span className="mt-2.5 block line-clamp-1 text-sm font-medium">{w.title}</span>
      <span className="block text-xs text-muted">{STATUS_LABELS[item.status]} · {OWNERSHIP_LABELS[item.ownership].toLowerCase()}</span>
    </button>
  )
}

const CIRCUMFERENCE = 2 * Math.PI * 50

function GoalRing({ done, goal, year, onChange }) {
  // start empty and fill on the next frame, so the ring sweeps round when the page opens
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(id)
  }, [])
  const offset = CIRCUMFERENCE * (1 - (shown ? Math.min(1, done / goal) : 0))
  return (
    <div className="flex flex-[0_1_360px] items-center gap-5 rounded-xl bg-forest p-5 text-paper-card">
      <svg viewBox="0 0 120 120" className="h-24 w-24 shrink-0" role="img" aria-label={`${done} of ${goal} books read in ${year}`}>
        <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="12" />
        <circle cx="60" cy="60" r="50" fill="none" stroke="#E3A92B" strokeWidth="12" strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE} strokeDashoffset={offset} transform="rotate(-90 60 60)"
                className="transition-[stroke-dashoffset] duration-1000 ease-out" />
        <text x="60" y="60" textAnchor="middle" className="fill-paper-card font-serif text-[30px]">{done}</text>
        <text x="60" y="80" textAnchor="middle" className="fill-[#D7DDD0] text-[12px]">of {goal}</text>
      </svg>
      <div className="min-w-0">
        <p className="font-hand text-2xl text-mustard">{year} reading goal</p>
        <p className="text-sm text-[#D7DDD0]">{done >= goal ? 'Goal reached. Treat yourself to a new one.' : `${goal - done} to go. You've got this.`}</p>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={() => onChange(goal - 1)} aria-label="Lower the goal" className="h-9 w-9 rounded-full border-[1.5px] border-paper-card text-lg leading-none">−</button>
          <button type="button" onClick={() => onChange(goal + 1)} aria-label="Raise the goal" className="h-9 w-9 rounded-full border-[1.5px] border-paper-card text-lg leading-none">+</button>
        </div>
      </div>
    </div>
  )
}

function FinishedPile({ items, year }) {
  if (items.length === 0) return null
  const widths = [88, 78, 94, 82, 90]
  return (
    <section aria-labelledby="pile" className="rounded-xl border border-line bg-paper-card p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="pile" className="font-serif text-2xl font-medium sm:text-[28px]">Finished in {year}</h2>
        <span className="font-hand text-2xl text-forest">{items.length} {items.length === 1 ? 'book' : 'books'} and counting</span>
      </div>
      <ol className="mt-5 flex flex-col-reverse items-start gap-1">
        {items.slice(0, 12).map((item, n) => {
          const { bg, fg, light } = coverColours(item.work.title)
          return (
            <li key={item.id} className={`flex h-9 animate-rise items-center justify-between gap-3 rounded-[3px] px-4 ${light ? 'border-[1.5px] border-ink' : ''}`}
                style={{ background: bg, color: fg, width: `calc(${widths[n % 5]}% - ${n * 10}px)`, marginLeft: n * 10, maxWidth: 380 }}>
              <span className="truncate font-serif text-[15px]">{item.work.title}</span>
              {item.rating > 0 && <span className="shrink-0 text-xs" aria-label={`${item.rating} stars`}>{'★'.repeat(item.rating)}</span>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function EmptyShelves({ onTypeIn }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-paper-card text-center">
      <div className="px-6 pb-8 pt-12">
        <p className="hand">a little lonely in here</p>
        <p className="mt-1 font-serif text-3xl">Start your shelves.</p>
        <p className="mx-auto mt-3 max-w-md text-sm text-muted">
          Scan the books on your shelves at home, search for ones you want to read, or add books from the shop. They
          don&rsquo;t need to be bought here.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Link to="/discover/scan" className="btn-primary">Scan a barcode</Link>
          <Link to="/discover" className="btn-secondary">Find a book</Link>
          <button type="button" onClick={onTypeIn} className="btn-secondary">Type one in</button>
        </div>
      </div>
      <div className="mx-auto flex h-24 max-w-sm items-end justify-center gap-1.5 px-6" aria-hidden="true">
        {[['#C2562F', 56], ['#8FA58C', 72], ['#E3A92B', 64]].map(([bg, h]) => <span key={bg} className="w-8 rounded-t-[3px]" style={{ height: h, background: bg }} />)}
        <span className="h-14 w-8 origin-bottom-left rotate-12 rounded-t-[3px] bg-plum" />
      </div>
      <div className="plank mx-6 mb-8" />
    </div>
  )
}
