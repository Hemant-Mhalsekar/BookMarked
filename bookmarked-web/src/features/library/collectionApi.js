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
