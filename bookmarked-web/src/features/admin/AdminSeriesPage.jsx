import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Can from '../../components/Can'
import { Alert, Spinner, SubmitButton, TextInput } from '../../components/ui'
import { parseApiError } from '../../utils/errors'
import {
  useAdminSeriesListQuery,
  useAdminSeriesQuery,
  useCreateSeriesMutation,
  useDeleteSeriesMutation,
  useUpdateSeriesMutation,
} from '../series/seriesApi'
import { useAdminBooksQuery } from './adminCatalogApi'

/** /admin/series: series and their reading order. Pick one on the left, edit it on the right. */
export default function AdminSeriesPage() {
  const { data: list, isLoading, error } = useAdminSeriesListQuery()
  const [selected, setSelected] = useState(null) // series id, or 'new'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-medium tracking-tight">Series</h1>
          <p className="text-sm text-slate-500">Books in reading order. Readers see “Book 2 of 5” and get the next one suggested.</p>
        </div>
        <Can permission="BOOK_WRITE">
          <button type="button" className="btn-primary" onClick={() => setSelected('new')}>New series</button>
        </Can>
      </div>
      {error && <Alert type="error">{parseApiError(error).message}</Alert>}

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <ul className="divide-y divide-slate-100 self-start rounded-xl border border-slate-200 bg-white">
          {isLoading && <li className="p-4"><Spinner className="h-5 w-5" /></li>}
          {list?.length === 0 && <li className="p-4 text-sm text-slate-500">No series yet.</li>}
          {list?.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => setSelected(s.id)}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm ${selected === s.id ? 'bg-slate-100 font-medium' : 'hover:bg-slate-50'}`}>
                <span className="truncate">{s.name}</span>
                <span className="shrink-0 text-xs text-slate-500">{s.books} {s.books === 1 ? 'book' : 'books'}</span>
              </button>
            </li>
          ))}
        </ul>

        {selected === 'new' && <SeriesEditor key="new" onSaved={(s) => setSelected(s.id)} onDeleted={() => setSelected(null)} />}
        {typeof selected === 'number' && <LoadedEditor key={selected} id={selected} onDeleted={() => setSelected(null)} />}
        {selected == null && (
          <p className="self-start rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            Pick a series to edit, or start a new one.
          </p>
        )}
      </div>
    </div>
  )
}

function LoadedEditor({ id, onDeleted }) {
  const { data, error, isLoading } = useAdminSeriesQuery(id)
  if (isLoading) return <Spinner className="h-6 w-6" />
  if (error) return <Alert type="error">{parseApiError(error).message}</Alert>
  return <SeriesEditor existing={data} onSaved={() => {}} onDeleted={onDeleted} />
}

function SeriesEditor({ existing, onSaved, onDeleted }) {
  const [name, setName] = useState(existing?.name ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [books, setBooks] = useState(() => (existing?.books ?? []).map((b) => ({ ...b, label: b.label ?? '' })))
  const [saved, setSaved] = useState(false)
  const [create, createState] = useCreateSeriesMutation()
  const [update, updateState] = useUpdateSeriesMutation()
  const [remove, removeState] = useDeleteSeriesMutation()
  const saving = createState.isLoading || updateState.isLoading
  const apiError = createState.error ?? updateState.error ?? removeState.error

  useEffect(() => setSaved(false), [name, description, books])

  const move = (i, by) => setBooks((list) => {
    const next = [...list]
    const [item] = next.splice(i, 1)
    next.splice(i + by, 0, item)
    return next
  })

  const submit = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    const body = {
      name: name.trim(),
      description: description.trim() || null,
      books: books.map((b) => ({ bookId: b.bookId, label: b.label.trim() || null })),
    }
    try {
      const result = existing
        ? await update({ id: existing.id, ...body }).unwrap()
        : await create(body).unwrap()
      setSaved(true)
      onSaved(result)
    } catch {
      // shown below
    }
  }

  const drop = async () => {
    if (!window.confirm(`Delete the series “${existing.name}”? Its books stay in the shop.`)) return
    try {
      await remove(existing.id).unwrap()
      onDeleted()
    } catch {
      // shown below
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="font-semibold">{existing ? 'Edit series' : 'New series'}</h2>
        {existing && <Link to={`/series/${existing.slug}`} className="text-sm text-brand-700 underline underline-offset-4">View in the shop</Link>}
      </div>
      {apiError && <Alert type="error">{parseApiError(apiError).message}</Alert>}
      {saved && <Alert type="success">Saved.</Alert>}

      <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={160} required
                 hint="The web address is made from the name." />
      <div className="space-y-1.5">
        <label htmlFor="series-description" className="block text-sm font-medium text-slate-700">Description</label>
        <textarea id="series-description" rows={3} className="input" value={description} maxLength={2000}
                  onChange={(e) => setDescription(e.target.value)} />
      </div>

      <div>
        <h3 className="text-sm font-medium text-slate-700">Reading order</h3>
        <p className="text-xs text-slate-500">First to last. Leave the label empty to number books 1, 2, 3…, or write one such as “1.5” or “Prequel”.</p>
        {books.length === 0 && <p className="mt-3 text-sm text-slate-500">No books yet. Find them below.</p>}
        <ol className="stagger mt-3 space-y-2">
          {books.map((b, i) => (
            <li key={b.bookId} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-2">
              <span className="w-6 text-center text-sm font-semibold text-slate-500">{i + 1}</span>
              <span className={`min-w-0 flex-1 truncate text-sm ${b.active === false ? 'text-slate-400 line-through' : ''}`}
                    title={b.active === false ? 'Hidden in the shop, so readers don’t see it' : undefined}>{b.title}</span>
              <input aria-label={`Label for ${b.title}`} value={b.label} maxLength={20} placeholder={String(i + 1)}
                     onChange={(e) => setBooks((list) => list.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                     className="input !w-20 !py-1 text-sm" />
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${b.title} up`}
                      className="rounded px-2 py-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30">↑</button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === books.length - 1} aria-label={`Move ${b.title} down`}
                      className="rounded px-2 py-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30">↓</button>
              <button type="button" onClick={() => setBooks((list) => list.filter((_, j) => j !== i))} aria-label={`Remove ${b.title}`}
                      className="rounded px-2 py-1 text-red-600 hover:bg-red-50">✕</button>
            </li>
          ))}
        </ol>
        <BookFinder exclude={books.map((b) => b.bookId)}
                    onPick={(book) => setBooks((list) => [...list, { bookId: book.id, title: book.title, label: '', active: book.active }])} />
      </div>

      <Can permission="BOOK_WRITE">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SubmitButton loading={saving} className="btn-primary">{existing ? 'Save series' : 'Create series'}</SubmitButton>
          {existing && (
            <button type="button" onClick={drop} disabled={removeState.isLoading} className="text-sm font-medium text-red-600 hover:underline">
              Delete series
            </button>
          )}
        </div>
      </Can>
    </form>
  )
}

/** Search the catalogue and add a book to the end of the order. */
function BookFinder({ exclude, onPick }) {
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300)
    return () => clearTimeout(t)
  }, [text])
  const { data, isFetching } = useAdminBooksQuery({ q, size: 8, page: 0 }, { skip: q.length < 2 })
  const results = (data?.content ?? []).filter((b) => !exclude.includes(b.id))

  return (
    <div className="mt-4">
      <label htmlFor="series-find" className="block text-sm font-medium text-slate-700">Add a book</label>
      <input id="series-find" type="search" className="input mt-1.5" placeholder="Search by title, author or ISBN"
             value={text} onChange={(e) => setText(e.target.value)} />
      {q.length >= 2 && (
        <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {isFetching && !data && <li className="p-3"><Spinner className="h-4 w-4" /></li>}
          {data && results.length === 0 && <li className="p-3 text-sm text-slate-500">No other books match.</li>}
          {results.map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => { onPick(b); setText('') }}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50">
                <span className="min-w-0 truncate">{b.title} <span className="text-slate-500">· {b.authors.join(', ')}</span></span>
                <span className="shrink-0 text-xs font-medium text-brand-700">Add</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
