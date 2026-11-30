import { useCallback, useEffect, useRef, useState } from 'react'
import FlipBook from './FlipBook'
import BookmarksPanel from './BookmarksPanel'
import ReaderSettings from './ReaderSettings'
import { pageSounds } from './pageSounds'
import { useReaderPrefs } from './readerPrefs'
import './reader.css'

function useNarrow() {
  const query = '(max-width: 767px)'
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches)
  useEffect(() => {
    const mq = window.matchMedia?.(query)
    if (!mq) return undefined
    const on = () => setNarrow(mq.matches)
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])
  return narrow
}

const Icon = ({ d, className = 'h-[19px] w-[19px]', fill = 'none' }) => (
  <svg viewBox="0 0 24 24" className={className} fill={fill} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)
/** How wide the book may be; the height left between the two bars sets it when fitting. */
function maxWidthFor({ narrow, singlePage, zoomed, fit }) {
  if (narrow) return '520px'
  if (zoomed) return singlePage ? 'min(1000px, 100%)' : 'min(1480px, 100%)'
  return singlePage
    ? `min(620px, calc((100dvh - 230px) * ${fit.toFixed(3)}))`
    : `min(1080px, calc((100dvh - 230px) * ${(fit * 2).toFixed(3)}))`
}

const RIBBON = 'M7 3.5h10a1 1 0 0 1 1 1V21l-6-4-6 4V4.5a1 1 0 0 1 1-1z'

/**
 * The e-book reader: the book on a desk, a quiet toolbar (back, title, bookmark, bookmarks,
 * settings, full screen) and one bar at the bottom (previous · scrubber · next).
 *
 * `bookmarks` is optional: { items, add(page), remove(bookmark), error } (samples have none).
 */
export default function BookReader({ file, title, authors = [], coverUrl, initialPage = 1, onPageChange, onBack, backLabel = 'Back', bookmarks, banner }) {
  const [prefs, update] = useReaderPrefs()
  const narrow = useNarrow()
  const bookRef = useRef(null)
  const rootRef = useRef(null)
  const [panel, setPanel] = useState(null)
  const [state, setState] = useState({ page: Math.max(1, initialPage || 1), total: 0, isFrontCover: false, isBackCover: false, orientation: 'landscape' })
  const [scrub, setScrub] = useState(null)
  const [full, setFull] = useState(false)
  // width ÷ height of a page; tall comics need a narrower book to fit the window
  const [aspect, setAspect] = useState(0.72)
  const singlePage = narrow ? false : prefs.singlePage
  const surfaceClass = `bm-reader bm-reader-${prefs.surface}`

  useEffect(() => pageSounds.setEnabled(prefs.sound), [prefs.sound])

  useEffect(() => {
    const onKey = (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || panel) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault()
        bookRef.current?.next()
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        bookRef.current?.prev()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panel])

  useEffect(() => {
    const onChange = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const onPageChangeRef = useRef(onPageChange)
  onPageChangeRef.current = onPageChange
  const onFlip = useCallback((info) => {
    setState({ page: info.page, total: info.totalPages, isFrontCover: info.isFrontCover, isBackCover: info.isBackCover, orientation: info.orientation })
    if (!info.isFrontCover) onPageChangeRef.current?.(info.page, info.totalPages)
  }, [])

  const { page, total, isFrontCover, isBackCover, orientation } = state
  const mark = bookmarks?.items.find((b) => b.page === page)
  const toggleMark = () => (mark ? bookmarks.remove(mark) : bookmarks.add(page))
  const togglePanel = (p) => setPanel((cur) => (cur === p ? null : p))
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen?.() : rootRef.current?.requestFullscreen?.())

  const label = !total
    ? 'Opening…'
    : isFrontCover ? 'Front cover'
      : isBackCover ? 'Back cover'
        : orientation === 'landscape' && !singlePage && page < total ? `Pages ${page}–${page + 1} of ${total}` : `Page ${page} of ${total}`
  const shown = scrub ?? page
  const pct = total > 1 ? Math.round(((page - 1) / (total - 1)) * 100) : 0
  const fit = Math.max(0.65, Math.min(1.45, aspect)) * 1.03
  const spine = !singlePage && !narrow && orientation === 'landscape' && !isFrontCover && !isBackCover
  const commitScrub = () => {
    if (scrub != null) bookRef.current?.goTo(scrub)
    setScrub(null)
  }

  const iconBtn = 'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--r-ink2)] transition-colors hover:bg-[var(--r-chip)] hover:text-[var(--r-ink)] aria-[expanded=true]:bg-[var(--r-chip)] aria-[pressed=true]:text-[var(--r-accent)]'

  return (
    <div ref={rootRef} className={`${surfaceClass} relative flex min-h-[100dvh] w-full flex-col overflow-x-clip transition-colors duration-300`}>
      <header className="sticky top-0 z-30 border-b border-[var(--r-line)] bg-[var(--r-bg)] px-2 backdrop-blur-md sm:px-5">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2 sm:h-16">
          <button type="button" onClick={onBack} className="flex h-10 shrink-0 items-center gap-1 rounded-full pl-2 pr-3 text-sm font-medium hover:bg-[var(--r-chip)]">
            <Icon d="M15 18l-6-6 6-6" className="h-5 w-5" />
            <span className="hidden sm:inline">{backLabel}</span>
          </button>
          <div className="min-w-0 flex-1 px-1 text-center">
            <p className="truncate font-serif text-[15px] font-medium sm:text-base">{title}</p>
            <p className="truncate text-[11px] tabular-nums text-[var(--r-ink3)]" aria-live="polite">{label}</p>
          </div>
          <div className="flex shrink-0 items-center">
            {bookmarks && (
              <>
                <button type="button" onClick={toggleMark} disabled={!total || isFrontCover || isBackCover} aria-pressed={Boolean(mark)}
                        aria-label={mark ? 'Remove the bookmark on this page' : 'Bookmark this page'} className={`${iconBtn} disabled:opacity-40`}>
                  <Icon d={RIBBON} fill={mark ? 'currentColor' : 'none'} />
                </button>
                <button type="button" onClick={() => togglePanel('bookmarks')} aria-expanded={panel === 'bookmarks'}
                        aria-label={`Bookmarks (${bookmarks.items.length})`} className={iconBtn}>
                  <Icon d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
                  {bookmarks.items.length > 0 && (
                    <span className="absolute right-0.5 top-0.5 h-4 min-w-4 rounded-full bg-[var(--r-accent)] px-1 text-[10px] font-semibold leading-4 text-white">{bookmarks.items.length}</span>
                  )}
                </button>
              </>
            )}
            <button type="button" onClick={() => togglePanel('settings')} aria-expanded={panel === 'settings'} aria-label="Reading settings" className={iconBtn}>
              <Icon d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" />
            </button>
            <button type="button" onClick={toggleFull} aria-pressed={full} aria-label={full ? 'Leave full screen' : 'Full screen'} className={`${iconBtn} hidden sm:flex`}>
              <Icon d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} />
            </button>
          </div>
        </div>
        <div className="h-[3px] w-full bg-[var(--r-line)]" aria-hidden="true">
          <div className="h-full bg-[var(--r-accent)] transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      </header>

      {banner}

      <main className="relative flex w-full flex-1 flex-col items-center justify-center px-3 pb-[calc(96px+env(safe-area-inset-bottom,0px))] pt-4 sm:px-6 sm:pt-6">
        {/* Fit: the whole book fits the window. Enlarged: the book takes the width and you scroll down the page. */}
        <section aria-label={`Reading ${title}`} className="relative mx-auto w-full transition-[max-width] duration-300"
                 style={{ maxWidth: maxWidthFor({ narrow, singlePage, zoomed: prefs.zoomed, fit }) }}>
          <div className="relative mx-auto sm:rounded-2xl sm:border sm:border-[var(--r-line)] sm:bg-[var(--r-card)] sm:p-3 sm:shadow-lg">
            <div className="relative overflow-hidden rounded-lg shadow-[0_14px_32px_-14px_rgba(0,0,0,.5)] sm:shadow-none"
                 data-page-texture={prefs.texture} style={{ '--page-texture-opacity': String(prefs.textureStrength / 100) }}>
              <FlipBook ref={bookRef} file={file} title={title} authors={authors} coverUrl={coverUrl} initialPage={initialPage}
                        singlePage={singlePage} narrow={narrow} zoomed={prefs.zoomed} curl={prefs.curl} onFlip={onFlip} onShape={setAspect} />
              {spine && <div className="bm-spine-crease pointer-events-none absolute inset-y-0 left-1/2 z-10 hidden w-10 -translate-x-1/2 md:block" aria-hidden="true" />}
            </div>
          </div>
        </section>
      </main>

      <nav aria-label="Page navigation" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))]">
        <div className="pointer-events-auto mx-auto flex max-w-xl items-center gap-1 rounded-full border border-[var(--r-line)] bg-[var(--r-card)] p-1.5 shadow-lg backdrop-blur-md sm:gap-2">
          <button type="button" onClick={() => bookRef.current?.prev()} disabled={!total || isFrontCover} aria-label="Previous page"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-[var(--r-chip)] disabled:opacity-30">
            <Icon d="M15 18l-6-6 6-6" className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-3 px-1">
            <input type="range" min="1" max={Math.max(1, total)} value={Math.min(shown, Math.max(1, total))} disabled={!total}
                   onChange={(e) => setScrub(Number(e.target.value))} onPointerUp={commitScrub} onKeyUp={commitScrub} onBlur={commitScrub}
                   aria-label="Jump to page" aria-valuetext={`Page ${shown} of ${total}`} className="min-w-0 flex-1" />
            <span className="whitespace-nowrap text-xs font-medium tabular-nums text-[var(--r-ink2)]">{shown} <span className="text-[var(--r-ink3)]">/ {total || '…'}</span></span>
          </div>
          <button type="button" onClick={() => bookRef.current?.next()} disabled={!total || isBackCover} aria-label="Next page"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-[var(--r-chip)] disabled:opacity-30">
            <Icon d="M9 18l6-6-6-6" className="h-5 w-5" />
          </button>
        </div>
      </nav>

      <ReaderSettings open={panel === 'settings'} onClose={() => setPanel(null)} surfaceClass={surfaceClass} container={rootRef.current}
                      prefs={prefs} update={update} isNarrow={narrow} />
      {bookmarks && (
        <BookmarksPanel open={panel === 'bookmarks'} onClose={() => setPanel(null)} surfaceClass={surfaceClass} container={rootRef.current}
                        page={page} bookmarks={bookmarks.items} isMarked={Boolean(mark)} error={bookmarks.error}
                        onToggle={toggleMark} onRemove={bookmarks.remove} onJump={(p) => bookRef.current?.goTo(p)} />
      )}
    </div>
  )
}
