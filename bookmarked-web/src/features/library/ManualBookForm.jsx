import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Spinner } from '../../components/ui'
import { parseApiError } from '../../utils/errors'
import { ADD_CHOICES, checkManual, manualBody, useAddManualBookMutation, useUpdateManualBookMutation } from './collectionApi'

const empty = { title: '', subtitle: '', authors: '', year: '', publisher: '', pages: '' }

function fromItem(item) {
  return {
    title: item.work.title ?? '',
    subtitle: item.work.subtitle ?? '',
    authors: (item.work.authors ?? []).join(', '),
    year: item.work.firstPublishedYear ?? '',
    publisher: item.edition?.publisher ?? '',
    pages: item.edition?.pageCount ?? '',
  }
}

/**
 * "Type it in": a book no catalogue knows (a family recipe book, a local edition). Only the
 * reader sees it. With `item`, edits a book they typed in before.
 */
export default function ManualBookForm({ item, initialTitle = '', onDone, onClose }) {
  const [form, setForm] = useState(() => (item ? fromItem(item) : { ...empty, title: initialTitle }))
  const [choice, setChoice] = useState('want')
  const [touched, setTouched] = useState(false)
  const [add, addState] = useAddManualBookMutation()
  const [update, updateState] = useUpdateManualBookMutation()
  const saving = addState.isLoading || updateState.isLoading
  const apiError = addState.error ?? updateState.error
  const errors = touched ? checkManual(form) : {}
  const titleRef = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    titleRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const submit = async (e) => {
    e.preventDefault()
    setTouched(true)
    if (Object.keys(checkManual(form)).length > 0) return
    const body = manualBody(form)
    try {
      const result = item
        ? await update({ id: item.id, ...body }).unwrap()
        : (await add({ ...body, ...ADD_CHOICES.find((c) => c.key === choice).body }).unwrap()).item
      onDone(result)
    } catch {
      // shown below
    }
  }

  const field = (key, label, props = {}) => (
    <div>
      <label htmlFor={`manual-${key}`} className="text-[13px] font-semibold">{label}</label>
      <input id={`manual-${key}`} value={form[key]} onChange={(e) => set({ [key]: e.target.value })}
             aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `manual-${key}-error` : undefined}
             className={`input mt-1 ${errors[key] ? 'input-error' : ''}`} {...props} />
      {errors[key] && <p id={`manual-${key}-error`} className="mt-1 text-xs text-coral-deep">{errors[key]}</p>}
    </div>
  )

  // on the page itself, so a sliding sheet it was opened from can't trap it
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="presentation">
      <div className="animate-fade absolute inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="manual-title-heading" noValidate
            className="relative max-h-[92dvh] w-full max-w-lg animate-rise overflow-y-auto rounded-t-[26px] bg-paper-card p-6 shadow-lg sm:rounded-2xl sm:p-7">
        <p className="hand">{item ? 'fix the details' : 'not in any catalogue?'}</p>
        <h2 id="manual-title-heading" className="font-serif text-3xl leading-tight">{item ? 'Edit this book' : 'Type it in'}</h2>
        {!item && <p className="mt-1 text-sm text-muted">For books we can’t find: family books, local editions, zines. Only you will see it.</p>}

        <div className="mt-5 space-y-3.5">
          {field('title', 'Title', { ref: titleRef, maxLength: 255, required: true, autoComplete: 'off' })}
          {field('authors', 'Author', { maxLength: 400, placeholder: 'Separate several with commas', autoComplete: 'off' })}
          {field('subtitle', 'Subtitle (optional)', { maxLength: 255, autoComplete: 'off' })}
          <div className="grid grid-cols-3 gap-3">
            {field('year', 'Year', { inputMode: 'numeric', maxLength: 4 })}
            {field('pages', 'Pages', { inputMode: 'numeric', maxLength: 5 })}
            <div className="col-span-3 sm:col-span-1">{field('publisher', 'Publisher', { maxLength: 255 })}</div>
          </div>
        </div>

        {!item && (
          <fieldset className="mt-5">
            <legend className="text-[13px] font-semibold">Where does it go?</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {ADD_CHOICES.map((c) => (
                <button key={c.key} type="button" aria-pressed={choice === c.key} onClick={() => setChoice(c.key)}
                        className={`min-h-[44px] rounded-lg border-[1.5px] px-2 text-sm font-medium transition-colors ${choice === c.key ? 'border-forest bg-forest text-paper-card' : 'border-line bg-paper hover:border-forest'}`}>
                  {c.label}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {apiError && <p className="mt-4 text-sm text-coral-deep" role="alert">{parseApiError(apiError).message}</p>}

        <div className="mt-6 flex flex-wrap justify-end gap-2.5">
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving && <Spinner className="h-4 w-4" />}
            {item ? 'Save' : 'Add to my shelves'}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
