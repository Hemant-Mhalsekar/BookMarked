import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

/** A sheet from the bottom on phones, a floating panel on the right on larger screens. */
export default function ReaderPanel({ open, title, onClose, surfaceClass, container, children }) {
  const panelRef = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', onKey)
    requestAnimationFrame(() => panelRef.current?.focus())
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!open) return null
  return createPortal(
    <div className={`fixed inset-0 z-50 ${surfaceClass}`} style={{ background: 'transparent' }}>
      <div className="animate-fade absolute inset-0 bg-black/40 sm:bg-black/10" onClick={onClose} aria-hidden="true" />
      <section ref={panelRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
               className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] animate-rise flex-col rounded-t-[26px] border border-[var(--r-line)] bg-[var(--r-card)] text-[var(--r-ink)] shadow-lg focus:outline-none sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-[76px] sm:max-h-[calc(100dvh-100px)] sm:w-[380px] sm:rounded-2xl">
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true"><span className="h-1 w-10 rounded-full bg-[var(--r-chip2)]" /></div>
        <header className="flex items-center justify-between gap-3 px-5 pb-3 pt-3 sm:pt-5">
          <h2 className="font-serif text-2xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--r-chip)] hover:bg-[var(--r-chip2)]">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(20px+env(safe-area-inset-bottom,0px))]">{children}</div>
      </section>
    </div>,
    // inside the reader itself, so the panel still shows in full screen
    container ?? document.body,
  )
}
