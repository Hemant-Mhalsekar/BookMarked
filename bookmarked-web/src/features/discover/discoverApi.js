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
    isbnLookup: build.query({
      query: (isbn) => `/discover/isbn/${encodeURIComponent(isbn)}`,
      providesTags: ['Discover'],
      keepUnusedDataFor: 300,
    }),
  }),
})

export const { useDiscoverSearchQuery, useForYouQuery, useIsbnLookupQuery, useLazyIsbnLookupQuery } = discoverApi

export const SEARCH_FIELDS = [
  { value: 'any', label: 'Everything' },
  { value: 'title', label: 'Title' },
  { value: 'author', label: 'Author' },
  { value: 'isbn', label: 'ISBN' },
  { value: 'publisher', label: 'Publisher' },
]
