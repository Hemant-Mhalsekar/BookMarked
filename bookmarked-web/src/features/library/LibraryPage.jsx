import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useSearchParams } from 'react-router-dom'
import { BRAND } from '../../brand'
import BookCover from '../../components/BookCover'
import { Alert, FullPageSpinner, Spinner } from '../../components/ui'
import { parseApiError } from '../../utils/errors'
import { selectUser } from '../auth/authSlice'
import { formatDateTime } from '../../utils/format'
import { fileUrl, progressPercent, progressText, useDownloadLinkMutation, useLibraryQuery } from './libraryApi'
import MyBooks from './MyBooks'

const TABS = [
  { key: 'books', label: 'My books' },
  { key: 'purchased', label: 'Purchased e-books' },
]

/** /library — "My books" (everything you track) and the e-books you bought here. */
export default function LibraryPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'purchased' ? 'purchased' : 'books'
  const user = useSelector(selectUser)

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-8 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="hand">{user ? `${user.fullName.split(' ')[0]}'s shelves` : 'your shelves'}</p>
          <h1 className="text-[42px] leading-none sm:text-[56px]">{BRAND.library}</h1>
        </div>
        <div role="tablist" aria-label="Library sections" className="flex rounded-full bg-kraft p-1">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" id={`tab-${t.key}`} aria-selected={tab === t.key} aria-controls={`panel-${t.key}`}
                    onClick={() => setParams(t.key === 'books' ? {} : { tab: t.key })}
                    className={`min-h-[40px] rounded-full px-4 text-sm font-medium transition-colors ${tab === t.key ? 'bg-ink text-paper-card' : 'text-ink hover:bg-paper-low'}`}>
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="mt-8">
        {tab === 'books' ? <MyBooks /> : <PurchasedEbooks />}
      </div>
    </div>
  )
}

function PurchasedEbooks() {
  const { data: books, isLoading, error } = useLibraryQuery()
  const [message, setMessage] = useState(null)

  if (isLoading) return <FullPageSpinner />

  return (
    <div>
      <p className="text-sm text-muted">Your e-books, ready to read in the browser or download.</p>
      <div className="mt-4 space-y-3">
        {error && <Alert type="error">{parseApiError(error).message}</Alert>}
        {message && <Alert type={message.type}>{message.text}</Alert>}
      </div>

      {books?.length === 0 && (
        <div className="py-16 text-center">
          <p className="text-slate-600">No e-books yet. E-books you buy appear here instantly.</p>
          <Link to="/books?format=EBOOK" className="btn-primary mt-4 inline-flex">Browse e-books</Link>
        </div>
      )}

      <ul className="stagger mt-6 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
        {books?.map((b) => <LibraryCard key={b.variantId} book={b} onMessage={setMessage} />)}
      </ul>
    </div>
  )
}

function LibraryCard({ book, onMessage }) {
  const [getDownload, { isLoading }] = useDownloadLinkMutation()
  const progress = progressText(book.lastPage, book.totalPages)
  const percent = progressPercent(book.lastPage, book.totalPages)

  const download = async () => {
    onMessage(null)
    try {
      const link = await getDownload(book.variantId).unwrap()
      // a plain navigation lets the browser save the watermarked file itself
      window.location.assign(fileUrl(link.url))
      onMessage({ type: 'success', text: `Downloading “${book.title}”. ${link.downloadsLeft} ${link.downloadsLeft === 1 ? 'download' : 'downloads'} left for this book.` })
    } catch (e) {
      onMessage({ type: 'error', text: parseApiError(e).message })
    }
  }

  return (
    <li className="flex flex-col">
      <Link to={book.available ? `/library/read/${book.variantId}` : `/book/${book.slug}`} className="block">
        <BookCover title={book.title} author={book.authors.join(', ')} src={book.coverImageUrl} />
      </Link>
      <div className="mt-2 flex-1">
        <p className="line-clamp-2 text-sm font-semibold">{book.title}</p>
        <p className="truncate text-xs text-slate-500">{book.authors.join(', ')}</p>
        {progress ? (
          <>
            <div className="mt-2 h-1.5 rounded-full bg-line" aria-hidden="true">
              <div className="h-1.5 rounded-full bg-coral" style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">{progress}</p>
          </>
        ) : (
          <p className="mt-2 text-[11px] text-slate-500">Bought {formatDateTime(book.purchasedAt)}</p>
        )}
      </div>
      {book.available ? (
        <div className="mt-2 flex gap-2">
          <Link to={`/library/read/${book.variantId}`} className="btn-primary flex-1 py-1.5 text-xs">
            {progress ? 'Continue' : 'Read'}
          </Link>
          <button type="button" className="btn-secondary py-1.5 text-xs" disabled={isLoading || book.downloadsLeft === 0}
                  title={book.downloadsLeft === 0 ? 'Download limit reached' : `${book.downloadsLeft} downloads left`}
                  onClick={download}>
            {isLoading ? <Spinner className="h-3 w-3" /> : book.fileFormat === 'CBZ' ? 'CBZ' : 'PDF'}
          </button>
        </div>
      ) : (
        <p className="mt-2 text-xs text-amber-700">Preparing your file…</p>
      )}
    </li>
  )
}
