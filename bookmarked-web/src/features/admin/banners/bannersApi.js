import { api } from '../../../app/api'

export const bannersApi = api.injectEndpoints({
  endpoints: (build) => ({
    adminBanners: build.query({
      query: () => '/admin/banners',
      providesTags: ['Banner'],
    }),
    saveBanner: build.mutation({
      query: ({ id, ...body }) => ({ url: id ? `/admin/banners/${id}` : '/admin/banners', method: id ? 'PUT' : 'POST', body }),
      invalidatesTags: ['Banner', 'Audit'],
    }),
    deleteBanner: build.mutation({
      query: (id) => ({ url: `/admin/banners/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Banner', 'Audit'],
    }),
  }),
})

export const { useAdminBannersQuery, useSaveBannerMutation, useDeleteBannerMutation } = bannersApi

/** "2026-12-01T10:30" (datetime-local, the admin's time zone) ⇄ ISO instant. */
export const toLocalInput = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null)

/** Same rules as the server: https image; link is a site path or https; end after start. */
export function validateBanner(b) {
  const errors = {}
  if (!/^https:\/\/\S+$/.test(b.imageUrl.trim())) errors.imageUrl = 'Use an image address starting with https://'
  const link = b.link.trim()
  if (link && !/^\/(?!\/)\S*$/.test(link) && !/^https:\/\/\S+$/.test(link)) {
    errors.link = 'Link to a page here (starting with /) or an https:// address'
  }
  if (b.title.length > 120) errors.title = 'Keep the headline under 120 characters'
  if (b.startsAt && b.endsAt && new Date(b.endsAt) <= new Date(b.startsAt)) errors.endsAt = 'The end must be after the start'
  const order = Number(b.displayOrder)
  if (!Number.isInteger(order) || order < 0 || order > 999) errors.displayOrder = 'A whole number from 0 to 999'
  return errors
}

/** "Live", "Scheduled", "Ended" or "Hidden", for the list. */
export function bannerState(b, now = new Date()) {
  if (!b.active) return 'Hidden'
  if (b.startsAt && new Date(b.startsAt) > now) return 'Scheduled'
  if (b.endsAt && new Date(b.endsAt) <= now) return 'Ended'
  return 'Live'
}
