import { api } from '../../app/api'

export const collectionApi = api.injectEndpoints({
  endpoints: (build) => ({
    libraryItems: build.query({
      query: ({ status, ownership, q, sort } = {}) => ({
        url: '/library/items',
        params: { status: status || undefined, ownership: ownership || undefined, q: q || undefined, sort: sort || undefined },
      }),
      providesTags: ['LibraryItem'],
    }),
    libraryStats: build.query({
      query: () => '/library/items/stats',
      providesTags: ['LibraryItem'],
    }),
    addLibraryItem: build.mutation({
      query: (body) => ({ url: '/library/items', method: 'POST', body }),
      // search results show "in your library"
      invalidatesTags: ['LibraryItem', 'Discover'],
    }),
    addManualBook: build.mutation({
      query: (body) => ({ url: '/library/items/manual', method: 'POST', body }),
      invalidatesTags: ['LibraryItem'],
    }),
    updateManualBook: build.mutation({
      query: ({ id, ...body }) => ({ url: `/library/items/${id}/book`, method: 'PUT', body }),
      invalidatesTags: ['LibraryItem'],
    }),
    updateLibraryItem: build.mutation({
      query: ({ id, ...body }) => ({ url: `/library/items/${id}`, method: 'PATCH', body }),
      invalidatesTags: ['LibraryItem'],
    }),
    markLibrarySeen: build.mutation({
      query: () => ({ url: '/library/items/seen', method: 'POST' }),
      invalidatesTags: ['LibraryItem'],
    }),
    removeLibraryItem: build.mutation({
      query: (id) => ({ url: `/library/items/${id}`, method: 'DELETE' }),
      invalidatesTags: ['LibraryItem', 'Discover'],
    }),
  }),
})

export const {
  useLibraryItemsQuery,
  useLibraryStatsQuery,
  useAddLibraryItemMutation,
  useAddManualBookMutation,
  useUpdateManualBookMutation,
  useUpdateLibraryItemMutation,
  useRemoveLibraryItemMutation,
  useMarkLibrarySeenMutation,
} = collectionApi

export const STATUS_LABELS = {
  WANT_TO_READ: 'Want to read',
  READING: 'Reading',
  COMPLETED: 'Finished',
  UNREAD: 'Not started',
  SKIPPED: 'Set aside',
}

export const OWNERSHIP_LABELS = {
  NONE: 'Not owned',
  PHYSICAL: 'Paper copy',
  DIGITAL: 'Digital copy',
  BOTH: 'Paper & digital',
}

/** The quick choices when adding a book. */
export const ADD_CHOICES = [
  { key: 'want', label: 'Want to read', body: { status: 'WANT_TO_READ' } },
  { key: 'paper', label: 'I own it: paper copy', body: { ownership: 'PHYSICAL' } },
  { key: 'digital', label: 'I own it: digital copy', body: { ownership: 'DIGITAL' } },
  { key: 'reading', label: "I'm reading it", body: { status: 'READING' } },
]

/** Authors typed in one box: "A, B and C" → ["A", "B", "C"]. */
export function splitAuthors(text) {
  return (text ?? '')
    .split(/\s*(?:,|;|&|\band\b)\s*/i)
    .map((a) => a.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .filter((a, i, all) => all.findIndex((b) => b.toLowerCase() === a.toLowerCase()) === i)
    .slice(0, 10)
}

/** What the "type it in" form sends, from its text fields. */
export function manualBody(form) {
  const num = (v) => (String(v ?? '').trim() === '' ? null : Number(String(v).trim()))
  return {
    title: form.title.trim(),
    subtitle: form.subtitle?.trim() || null,
    authors: splitAuthors(form.authors),
    year: num(form.year),
    publisher: form.publisher?.trim() || null,
    pages: num(form.pages),
  }
}

/** Checks the form before sending; returns { field: message }. */
export function checkManual(form) {
  const errors = {}
  const year = String(form.year ?? '').trim()
  const pages = String(form.pages ?? '').trim()
  if (!form.title.trim()) errors.title = 'Enter the title.'
  if (year && (!/^\d{4}$/.test(year) || Number(year) < 1000 || Number(year) > 2100)) errors.year = 'A year such as 1998.'
  if (pages && (!/^\d{1,5}$/.test(pages) || Number(pages) < 1 || Number(pages) > 20000)) errors.pages = 'A number of pages.'
  return errors
}
