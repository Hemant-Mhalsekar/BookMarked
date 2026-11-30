import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Spinner } from '../../components/ui'
import { parseApiError } from '../../utils/errors'
import { selectUser } from '../auth/authSlice'
import { ADD_CHOICES, useAddLibraryItemMutation } from '../library/collectionApi'

/**
 * "Add to My Library" with the four quick choices. `target` names the book the way the
 * API expects it: { isbn } | { source, ref } | { bookId }. Shows "In your library"
 * once added (or when `libraryItemId` says it already is).
 */
export default function AddToLibrary({ target, libraryItemId, via = 'SEARCH', compact = false, hint, onAdded }) {
  const user = useSelector(selectUser)
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [added, setAdded] = useState(null)
  const [error, setError] = useState(null)
  const [add, { isLoading }] = useAddLibraryItemMutation()
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const close = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false)
    }
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  if (user?.accountType === 'STAFF') return null
  if (libraryItemId || added) {
    return (
      <Link to="/library" className={`inline-flex items-center gap-1.5 text-[13px] font-medium text-forest ${compact ? '' : 'min-h-[44px] rounded-full bg-forest-soft px-4'}`}>
        <span aria-hidden="true">✓</span> {added ?? 'In your library'}
      </Link>
    )
  }

  const choose = async (choice) => {
    setOpen(false)
    setError(null)
    try {
      const res = await add({ ...target, ...choice.body, via }).unwrap()
      setAdded(res.created ? `Added · ${choice.label}` : 'Already in your library')
      onAdded?.(res.item)
    } catch (e) {
      setError(parseApiError(e).message)
    }
  }

  return (
    <div className="relative inline-block text-left" ref={ref}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} disabled={isLoading}
              onClick={() => (user ? setOpen((o) => !o) : navigate('/login', { state: { from: location } }))}
              className={compact ? 'link text-[13px]' : 'btn-primary'}>
        {isLoading && <Spinner className="h-4 w-4" />}
        Add to My Library
      </button>
      {hint && <span className="ml-2 text-muted">{hint}</span>}
      {open && (
        <ul role="menu" className="absolute left-0 z-30 mt-2 w-60 overflow-hidden rounded-xl border border-line bg-paper-card py-1 text-sm shadow-lg">
          {ADD_CHOICES.map((c) => (
            <li key={c.key} role="none">
              <button type="button" role="menuitem" onClick={() => choose(c)}
                      className="block w-full px-4 py-2.5 text-left hover:bg-paper-low focus:bg-paper-low focus:outline-none">
                {c.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-1 text-xs text-coral-deep" role="alert">{error}</p>}
    </div>
  )
}
