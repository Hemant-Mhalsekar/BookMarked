import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Alert, Spinner } from '../../components/ui'
import { parseApiError } from '../../utils/errors'
import { formatPrice } from '../../utils/format'
import { useBookFinderQuery } from './discoverApi'

const SECTIONS = [
  { kind: 'SHOP', title: 'In the BookMarked shop', aside: 'from our shelves' },
  { kind: 'FREE', title: 'Free and legal', aside: 'out of copyright' },
  { kind: 'BORROW', title: 'Borrow it free', aside: 'from a library' },
  { kind: 'BUY', title: 'Buy it elsewhere', aside: 'prices from official stores' },
]

function checkedText(iso) {
  const at = new Date(iso)
  return at.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

/** /discover/finder?title=&author= — where to get a book legally: our shop, free copies, loans, official prices. */
export default function BookFinderPage() {
  const [params, setParams] = useSearchParams()
  const title = params.get('title') ?? ''
  const author = params.get('author') ?? ''
  const [form, setForm] = useState({ title, author })
  useEffect(() => setForm({ title, author }), [title, author])

  const ready = title.trim().length >= 2
  const { data, error, isFetching } = useBookFinderQuery({ title, author }, { skip: !ready })

  const submit = (e) => {
    e.preventDefault()
    if (form.title.trim().length < 2) return
    const next = { title: form.title.trim() }
    if (form.author.trim()) next.author = form.author.trim()
    setParams(next)
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-12">
      <Link to="/discover" className="link text-sm">← Back to Discover</Link>
      <p className="hand mt-4">every legal way to read it</p>
      <h1 className="text-[40px] leading-tight sm:text-[52px]">Book Finder</h1>
      <p className="mt-2 max-w-2xl text-[15px] text-muted">
        Our shop first, then free public-domain copies, free library loans and prices from official stores. No pirate sites, ever.
      </p>

      <form onSubmit={submit} className="mt-6 grid gap-2 sm:grid-cols-[1fr_1fr_auto]" role="search">
        <label htmlFor="finder-title" className="sr-only">Title</label>
        <input id="finder-title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
               placeholder="Title, e.g. Pride and Prejudice" maxLength={200} className="input rounded-full px-5" />
        <label htmlFor="finder-author" className="sr-only">Author (optional)</label>
        <input id="finder-author" value={form.author} onChange={(e) => setForm((f) => ({ ...f, author: e.target.value }))}
               placeholder="Author (optional)" maxLength={120} className="input rounded-full px-5" />
        <button type="submit" className="btn-primary" disabled={form.title.trim().length < 2}>Find it</button>
      </form>

      {!ready && (
        <p className="mt-10 rounded-xl border-2 border-dashed border-line bg-paper-card px-6 py-10 text-center text-muted">
          Type a title to see where you can read it.
        </p>
      )}
      {ready && isFetching && !data && (
        <p className="mt-10 flex items-center gap-2 text-muted"><Spinner /> Checking the shop, libraries and stores…</p>
      )}
      {ready && error && <div className="mt-8"><Alert type="error">{parseApiError(error).message}</Alert></div>}
      {ready && data && <Results data={data} busy={isFetching} />}
    </div>
  )
}

function Results({ data, busy }) {
  const options = (data.options ?? []).filter((o) => o.url)
  const byKind = (kind) => options.filter((o) => o.kind === kind)
  const nothing = options.length === 0
  return (
    <div className="mt-10 space-y-10" aria-busy={busy}>
      {data.unavailable?.length > 0 && (
        <Alert type="warning">{data.unavailable.join(' and ')} didn’t answer just now, so this list may be missing some. Try again in a minute.</Alert>
      )}
      {nothing && (
        <div className="rounded-xl border-2 border-dashed border-line bg-paper-card px-6 py-10 text-center">
          <p className="font-serif text-xl">We couldn’t find “{data.title}” anywhere we check.</p>
          <p className="mt-2 text-sm text-muted">Check the spelling, or leave the author out. Newer books are rarely free.</p>
        </div>
      )}
      {SECTIONS.map((s) => {
        const options = byKind(s.kind)
        if (options.length === 0) return null
        return (
          <section key={s.kind} aria-labelledby={`finder-${s.kind}`}>
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h2 id={`finder-${s.kind}`} className="section-title">{s.title}</h2>
              <span className="hand">{s.aside}</span>
            </div>
            <ul className="stagger mt-4 space-y-3">
              {options.map((o, i) => <Option key={`${o.source}-${i}`} option={o} />)}
            </ul>
          </section>
        )
      })}
      {!nothing && (
        <p className="text-xs text-muted">
          Checked {checkedText(data.checkedAt)}. Prices and availability change; the seller’s page has the final word.
          {!data.pricesAvailable && ' Prices from other stores aren’t switched on here yet.'}
        </p>
      )}
    </div>
  )
}

function Option({ option: o }) {
  const internal = o.url.startsWith('/')
  const action = o.kind === 'SHOP' ? 'View in shop' : o.kind === 'BUY' ? 'Go to store' : o.kind === 'BORROW' ? 'Borrow' : 'Read'
  const linkProps = internal ? {} : { target: '_blank', rel: 'noopener noreferrer' }
  const LinkTag = internal ? Link : 'a'
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-line bg-paper-card p-4 sm:p-5">
      <div className="min-w-0 flex-[1_1_260px]">
        <p className="eyebrow">{o.source}{o.format ? ` · ${o.format}` : ''}</p>
        <p className="mt-1 font-serif text-lg leading-snug">{o.title}</p>
        {o.authors && <p className="text-[13px] text-muted">{o.authors}</p>}
        {o.note && <p className="mt-1 text-xs text-muted">{o.note}</p>}
      </div>
      <div className="flex items-center gap-3">
        {o.price != null && (
          <span className="font-semibold">{o.currency === 'INR' || !o.currency ? formatPrice(o.price) : `${o.currency} ${o.price}`}</span>
        )}
        {o.kind === 'FREE' && <span className="rounded-full bg-sage/30 px-2.5 py-0.5 text-xs font-semibold text-forest">Free</span>}
        {o.downloadUrl && (
          <a href={o.downloadUrl} className="btn-secondary !min-h-[40px] text-sm" rel="noopener noreferrer">Download EPUB</a>
        )}
        <LinkTag {...(internal ? { to: o.url } : { href: o.url })} {...linkProps}
                 className={`${o.kind === 'SHOP' ? 'btn-primary' : 'btn-secondary'} !min-h-[40px] text-sm`}>
          {action}{!internal && <span className="sr-only"> (opens a new tab)</span>}
        </LinkTag>
      </div>
    </li>
  )
}
