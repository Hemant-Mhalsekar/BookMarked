import { api } from '../../app/api'

export const discoverApi = api.injectEndpoints({
  endpoints: (build) => ({
    discoverSearch: build.query({
      query: ({ q, field = 'any' }) => ({ url: '/discover/search', params: { q, field } }),
      providesTags: ['Discover'],
      keepUnusedDataFor: 300,
    }),
    forYou: build.query({
      query: () => '/discover/for-you',
      providesTags: ['Discover'],
    }),
    bookFinder: build.query({
      query: ({ title, author }) => ({ url: '/discover/finder', params: { title, author: author || undefined } }),
      keepUnusedDataFor: 600,
    }),
    isbnLookup: build.query({
      query: (isbn) => `/discover/isbn/${encodeURIComponent(isbn)}`,
      providesTags: ['Discover'],
      keepUnusedDataFor: 300,
    }),
  }),
})

export const { useBookFinderQuery, useDiscoverSearchQuery, useForYouQuery, useIsbnLookupQuery, useLazyIsbnLookupQuery } = discoverApi

export const SEARCH_FIELDS = [
  { value: 'any', label: 'Everything' },
  { value: 'title', label: 'Title' },
  { value: 'author', label: 'Author' },
  { value: 'isbn', label: 'ISBN' },
  { value: 'publisher', label: 'Publisher' },
]

/** The Book Finder page for a book. */
export function finderLink(title, authors) {
  const author = Array.isArray(authors) ? authors[0] : authors
  const params = new URLSearchParams({ title })
  if (author) params.set('author', author)
  return `/discover/finder?${params}`
}
