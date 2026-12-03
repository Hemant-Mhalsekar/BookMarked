import { api } from '../../app/api'

export const seriesApi = api.injectEndpoints({
  endpoints: (build) => ({
    series: build.query({
      query: (slug) => `/series/${encodeURIComponent(slug)}`,
      providesTags: ['Series'],
    }),
    bookSeries: build.query({
      query: (slug) => `/books/${encodeURIComponent(slug)}/series`,
      providesTags: ['Series'],
    }),
    adminSeriesList: build.query({
      query: () => '/admin/series',
      providesTags: ['Series'],
    }),
    adminSeries: build.query({
      query: (id) => `/admin/series/${id}`,
      providesTags: ['Series'],
    }),
    createSeries: build.mutation({
      query: (body) => ({ url: '/admin/series', method: 'POST', body }),
      invalidatesTags: ['Series', 'Discover'],
    }),
    updateSeries: build.mutation({
      query: ({ id, ...body }) => ({ url: `/admin/series/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Series', 'Discover'],
    }),
    deleteSeries: build.mutation({
      query: (id) => ({ url: `/admin/series/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Series', 'Discover'],
    }),
  }),
})

export const {
  useSeriesQuery,
  useBookSeriesQuery,
  useAdminSeriesListQuery,
  useAdminSeriesQuery,
  useCreateSeriesMutation,
  useUpdateSeriesMutation,
  useDeleteSeriesMutation,
} = seriesApi

/** "Book 2 of 5", or the label staff gave it ("Book 1.5 of 5"). */
export function placeText(placement) {
  return `Book ${placement.label || placement.number} of ${placement.total}`
}
