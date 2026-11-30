/** The last few books identified on this device (Discover → "Recently discovered"). Per browser only. */
const KEY = 'bm.recentDiscoveries'
const MAX = 8

export function readRecentDiscoveries() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? list.slice(0, MAX) : []
  } catch {
    return []
  }
}

/** Keeps only what's needed to show a card again; newest first, no duplicates. */
export function rememberDiscovery(book) {
  if (!book?.title) return
  const entry = {
    key: book.isbn13 ?? `${book.source}:${book.ref}`,
    title: book.title,
    authors: book.authors ?? [],
    coverUrl: book.coverUrl ?? null,
    isbn13: book.isbn13 ?? null,
  }
  try {
    const next = [entry, ...readRecentDiscoveries().filter((b) => b.key !== entry.key)].slice(0, MAX)
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // private mode or storage full: nothing to remember
  }
}
