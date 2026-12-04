import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import BookCover from '../../components/BookCover'
import { parseApiError } from '../../utils/errors'
import { OWNERSHIP_LABELS, useRemoveLibraryItemMutation, useUpdateLibraryItemMutation } from './collectionApi'
import ManualBookForm from './ManualBookForm'
import { finderLink } from '../discover/discoverApi'

const PANEL_STATUSES = [
  { value: 'WANT_TO_READ', label: 'Want to read' },
  { value: 'READING', label: 'Reading' },
  { value: 'COMPLETED', label: 'Finished' },
  { value: 'SKIPPED', label: 'Set aside' },
]

const BURST = [
  ['#E3A92B', -70, -60], ['#C2562F', 60, -70], ['#2F4A3A', 80, 20], ['#6B2D4F', -80, 30],
  ['#8FA58C', 10, -90], ['#E3A92B', -20, 80], ['#C2562F', 100, -20], ['#2F4A3A', -100, -10],
]

/** Everything about one book on your shelves: status, progress, rating, your copy, notes. */
export default function BookPanel({ item, onClose, onRemoved }) {
  const [update, { isLoading: saving }] = useUpdateLibraryItemMutation()
  const [remove, { isLoading: removing }] = useRemoveLibraryItemMutation()
  const [error, setError] = useState(null)
  const [celebrate, setCelebrate] = useState(false)
  const [editing, setEditing] = useState(false)
  const [pct, setPct] = useState(item.progressPercent ?? 0)
  const [notes, setNotes] = useState(item.notes ?? '')
  const [noteState, setNoteState] = useState(null)
  const timer = useRef(null)
  const uid = useId()
  const w = item.work
  const authors = w.authors.join(', ')

  // another book selected, or the server answered: show its values
  useEffect(() => {
    setPct(item.progressPercent ?? 0)
  }, [item.id, item.progressPercent])
  useEffect(() => {
    setNotes(item.notes ?? '')
    setNoteState(null)
    setCelebrate(false)
  }, [item.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(timer.current), [])

  const patch = async (body) => {
    setError(null)
    try {
      const updated = await update({ id: item.id, ...body }).unwrap()
      if (updated.status === 'COMPLETED' && item.status !== 'COMPLETED') setCelebrate(true)
      else if (updated.status !== 'COMPLETED') setCelebrate(false)
      return updated
    } catch (e) {
      setError(parseApiError(e).message)
      return null
    }
  }

  // the slider saves once you stop moving it
  const slide = (value) => {
    setPct(value)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => patch({ progressPercent: value }), 450)
  }

  const saveNotes = async () => {
    if ((item.notes ?? '') === notes) return
    setNoteState('saving')
    const ok = await patch({ notes })
    setNoteState(ok ? 'saved' : null)
  }

  const drop = async () => {
    if (!window.confirm(`Take “${w.title}” off your shelves? Your notes and rating for it will be deleted.`)) return
    try {
      await remove(item.id).unwrap()
      onRemoved?.()
    } catch (e) {
      setError(parseApiError(e).message)
    }
  }

  return (
    <div className="relative">
      {celebrate && (
        <>
          <div className="pointer-events-none absolute left-14 top-16" aria-hidden="true">
            {BURST.map(([bg, dx, dy], i) => (
              <span key={i} className="absolute h-2.5 w-2.5 animate-burst rounded-sm" style={{ background: bg, '--dx': `${dx}px`, '--dy': `${dy}px` }} />
            ))}
          </div>
          <p className="absolute -right-1 -top-1 animate-stamp rounded-md border-[3px] border-coral bg-paper-card px-3 font-hand text-2xl text-coral" role="status">
            finished!
          </p>
        </>
      )}
      <div className="flex gap-4 pr-10">
        <div className="w-[84px] shrink-0">
          {w.storeSlug
            ? <Link to={`/book/${w.storeSlug}`}><BookCover title={w.title} author={authors} src={w.coverUrl} /></Link>
            : <BookCover title={w.title} author={authors} src={w.coverUrl} />}
        </div>
        <div className="min-w-0">
          <p className="eyebrow">{OWNERSHIP_LABELS[item.ownership]}</p>
          <h2 className="mt-1.5 font-serif text-2xl font-medium leading-tight">{w.title}</h2>
          {authors && <p className="mt-1 text-sm text-muted">{authors}</p>}
        </div>
      </div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Close" className="absolute right-0 top-0 flex h-10 w-10 items-center justify-center rounded-full hover:bg-paper-low">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      )}

      <p className="mb-2.5 mt-6 text-[13px] font-semibold">Where is it at?</p>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Reading status">
        {PANEL_STATUSES.map((s) => {
          const on = item.status === s.value
          return (
            <button key={s.value} type="button" aria-pressed={on} disabled={saving}
                    onClick={() => !on && patch({ status: s.value })}
                    className={`min-h-[44px] rounded-lg border-[1.5px] px-2 text-sm font-medium transition-colors ${on ? 'border-forest bg-forest text-paper-card' : 'border-line bg-paper hover:border-forest'}`}>
              {s.label}
            </button>
          )
        })}
      </div>

      {item.status === 'READING' && (
        <div className="mt-5">
          <div className="flex justify-between text-[13px]">
            <label htmlFor={`${uid}-progress`} className="font-semibold">How far in?</label>
            <span className="text-muted">{pct}% read</span>
          </div>
          <input id={`${uid}-progress`} type="range" min="0" max="100" step="1" value={pct}
                 onChange={(e) => slide(Number(e.target.value))} className="mt-2 w-full" />
        </div>
      )}

      <p className="mb-1 mt-5 text-[13px] font-semibold">Your rating</p>
      <div className="flex" role="group" aria-label={`Your rating for ${w.title}`}>
        {[1, 2, 3, 4, 5].map((n) => {
          const lit = n <= (item.rating ?? 0)
          return (
            <button key={n} type="button" disabled={saving} aria-pressed={item.rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
                    onClick={() => patch({ rating: item.rating === n ? 0 : n })}
                    className={`flex h-11 w-10 items-center justify-center text-3xl leading-none transition-transform ${lit ? 'scale-110 text-mustard' : 'text-line hover:text-mustard/60'}`}>
              ★
            </button>
          )
        })}
      </div>

      <p className="mb-2 mt-5 text-[13px] font-semibold">My copy</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Your copy">
        {Object.entries(OWNERSHIP_LABELS).map(([value, label]) => {
          const on = item.ownership === value
          return (
            <button key={value} type="button" aria-pressed={on} disabled={saving} onClick={() => !on && patch({ ownership: value })}
                    className={`min-h-[40px] rounded-full border-[1.5px] px-3.5 text-[13px] transition-colors ${on ? 'border-coral bg-blush' : 'border-line hover:border-coral'}`}>
              {label}
            </button>
          )
        })}
      </div>

      <div className="mb-2 mt-5 flex items-baseline justify-between">
        <label htmlFor={`${uid}-notes`} className="text-[13px] font-semibold">A note to future you</label>
        <span className="text-xs text-muted" aria-live="polite">{noteState === 'saving' ? 'Saving…' : noteState === 'saved' ? 'Saved' : ''}</span>
      </div>
      <textarea id={`${uid}-notes`} rows={3} maxLength={2000} value={notes}
                onChange={(e) => { setNotes(e.target.value); setNoteState(null) }} onBlur={saveNotes}
                placeholder="Who lent it to you, a line you loved…"
                className="w-full resize-y rounded-md border border-line bg-[#FFF8E6] bg-[repeating-linear-gradient(transparent_0_28px,#EAD9B6_28px_29px)] px-3 py-1 font-hand text-[22px] leading-[29px] text-[#3A2E24] focus:border-forest focus:outline-none" />

      {error && <p className="mt-2 text-sm text-coral-deep" role="alert">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {w.storeSlug
          ? <Link to={`/book/${w.storeSlug}`} className="link text-sm">See it in the shop</Link>
          : <Link to={finderLink(w.title, w.authors)} className="link text-sm">Where to read it</Link>}
        {w.source === 'MANUAL' && (
          <button type="button" onClick={() => setEditing(true)} className="link text-sm">Edit details</button>
        )}
        <span className="flex-1" />
        <button type="button" onClick={drop} disabled={removing} className="px-1 py-2.5 text-[13px] text-coral-deep underline underline-offset-4">
          Take off my shelves
        </button>
      </div>
      {editing && <ManualBookForm item={item} onClose={() => setEditing(false)} onDone={() => setEditing(false)} />}
    </div>
  )
}
