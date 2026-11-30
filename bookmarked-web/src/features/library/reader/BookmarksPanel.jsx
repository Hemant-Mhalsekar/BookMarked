import ReaderPanel from './ReaderPanel'

/** The ribbons in this book: jump to one, remove one, or mark the page you're on. */
export default function BookmarksPanel({ open, onClose, surfaceClass, container, page, bookmarks, isMarked, onToggle, onRemove, onJump, error }) {
  const sorted = [...bookmarks].sort((a, b) => a.page - b.page)
  return (
    <ReaderPanel open={open} onClose={onClose} title="Bookmarks" surfaceClass={surfaceClass} container={container}>
      <div className="flex flex-col gap-4">
        <button type="button" onClick={onToggle}
                className={`h-11 w-full rounded-full text-sm font-medium transition-colors ${isMarked ? 'bg-[var(--r-chip)] text-[var(--r-ink)]' : 'bg-[var(--r-accent)] text-white'}`}>
          {isMarked ? `Remove the bookmark on page ${page}` : `Bookmark page ${page}`}
        </button>
        {error && <p className="text-sm text-[var(--r-danger)]" role="alert">{error}</p>}
        {sorted.length === 0 ? (
          <div className="flex flex-col items-center gap-1 py-8 text-center">
            <span className="h-12 w-6 bg-[var(--r-accent)] [clip-path:polygon(0_0,100%_0,100%_100%,50%_78%,0_100%)]" aria-hidden="true" />
            <p className="mt-2 font-hand text-2xl">no ribbons yet</p>
            <p className="text-sm text-[var(--r-ink2)]">Bookmark a page and it will wait for you here, on any device.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-1">
            {sorted.map((b) => {
              const here = b.page === page
              return (
                <li key={b.id} className={`flex items-center gap-1 rounded-2xl transition-colors ${here ? 'bg-[var(--r-chip)]' : 'hover:bg-[var(--r-chip)]'}`}>
                  <button type="button" onClick={() => { onJump(b.page); onClose() }}
                          className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--r-line)] bg-[var(--r-card)] text-xs font-semibold tabular-nums">{b.page}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{b.label || `Page ${b.page}`}</span>
                      {here && <span className="block text-[11px] text-[var(--r-accent)]">You are here</span>}
                    </span>
                  </button>
                  <button type="button" onClick={() => onRemove(b)} aria-label={`Remove the bookmark on page ${b.page}`}
                          className="mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--r-ink3)] hover:bg-[var(--r-chip2)] hover:text-[var(--r-danger)]">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </ReaderPanel>
  )
}
