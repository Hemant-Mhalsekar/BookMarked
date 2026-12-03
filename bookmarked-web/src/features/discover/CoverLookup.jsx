import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Spinner } from '../../components/ui'
import { Results } from './DiscoverPage'

/**
 * The right-hand side after a cover photo: the photo, "reading the cover…", then the words we
 * read as an editable search and the books it finds. Nothing is added until the reader picks one.
 * `cover` is { phase: 'reading' | 'done' | 'failed', progress, preview, query }.
 */
export default function CoverLookup({ cover, onAgain }) {
  const [text, setText] = useState(cover.query ?? '')
  const [q, setQ] = useState(cover.query ?? '')

  useEffect(() => {
    setText(cover.query ?? '')
    setQ(cover.query ?? '')
  }, [cover.query])

  const search = (e) => {
    e.preventDefault()
    if (text.trim().length >= 2) setQ(text.trim())
  }

  return (
    <div className="animate-rise">
      <div className="flex gap-5 rounded-xl border border-line bg-paper-card p-5 sm:p-6">
        {cover.preview && (
          <img src={cover.preview} alt="Your cover photo" className="h-36 w-24 shrink-0 rounded-[3px_6px_6px_3px] object-cover shadow-cover sm:h-44 sm:w-28" />
        )}
        <div className="min-w-0 flex-1">
          {cover.phase === 'reading' ? (
            <>
              <p className="hand">squinting at the cover…</p>
              <p className="font-serif text-2xl">Reading the cover</p>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-kraft" role="progressbar" aria-label="Reading the cover"
                   aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((cover.progress ?? 0) * 100)}>
                <div className="h-full rounded-full bg-forest transition-[width] duration-300" style={{ width: `${Math.max(4, (cover.progress ?? 0) * 100)}%` }} />
              </div>
              <p className="mt-2 flex items-center gap-2 text-xs text-muted"><Spinner className="h-3.5 w-3.5" /> The first time takes a little longer while the reader loads.</p>
            </>
          ) : (
            <>
              <p className="hand">{q ? 'here’s what we read' : 'hmm, hard to read'}</p>
              <p className="font-serif text-2xl leading-snug">{q ? 'Is it one of these?' : 'We couldn’t make out the words'}</p>
              <p className="mt-1 text-sm text-muted">
                {q ? 'Fix any words we got wrong and search again.' : 'Fancy lettering is hard to read. Type the title and we’ll find it.'}
              </p>
              <form onSubmit={search} className="mt-3 flex gap-2">
                <label htmlFor="cover-q" className="sr-only">Words from the cover</label>
                <input id="cover-q" value={text} onChange={(e) => setText(e.target.value)} maxLength={120}
                       placeholder="Title and author" className="input flex-1" autoFocus={!q} />
                <button type="submit" className="btn rounded-lg bg-ink px-5 text-paper-card hover:bg-black" disabled={text.trim().length < 2}>Search</button>
              </form>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
                <button type="button" onClick={onAgain} className="text-coral-deep underline underline-offset-4">Try another photo</button>
                <Link to={`/library?add=manual&title=${encodeURIComponent(q)}`} className="text-ink underline underline-offset-4">None of these? Add it by hand</Link>
              </div>
            </>
          )}
        </div>
      </div>
      {cover.phase !== 'reading' && q && <Results q={q} field="any" />}
    </div>
  )
}
