import { useState } from 'react'
import { Alert, Spinner, SubmitButton, TextInput } from '../../../components/ui'
import { parseApiError } from '../../../utils/errors'
import { formatDateTime } from '../../../utils/format'
import {
  bannerState,
  fromLocalInput,
  toLocalInput,
  useAdminBannersQuery,
  useDeleteBannerMutation,
  useSaveBannerMutation,
  validateBanner,
} from './bannersApi'

const STATE_STYLE = {
  Live: 'bg-emerald-50 text-emerald-700',
  Scheduled: 'bg-sky-50 text-sky-700',
  Ended: 'bg-slate-100 text-slate-600',
  Hidden: 'bg-slate-100 text-slate-600',
}

/** Home page hero banners (BANNER_MANAGE). Up to six live ones show, lowest order first. */
export default function AdminBannersPage() {
  const { data: banners, isLoading, error } = useAdminBannersQuery()
  const [editing, setEditing] = useState(null)   // null | 'new' | banner
  const [message, setMessage] = useState(null)

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-medium tracking-tight">Banners</h1>
          <p className="text-sm text-slate-500">The home page shows up to six live banners in order, rotating every few seconds.</p>
        </div>
        {!editing && <button type="button" className="btn-primary" onClick={() => setEditing('new')}>Add banner</button>}
      </div>
      <div className="mt-4 space-y-3">
        {error && <Alert type="error">{parseApiError(error).message}</Alert>}
        {message && <Alert type="success">{message}</Alert>}
        {editing && (
          <BannerForm key={editing === 'new' ? 'new' : editing.id} banner={editing === 'new' ? null : editing}
                      onClose={() => setEditing(null)}
                      onSaved={(text) => {
                        setEditing(null)
                        setMessage(text)
                      }} />
        )}
      </div>
      <ul className="mt-4 space-y-3">
        {isLoading && <li><Spinner className="mx-auto h-5 w-5" /></li>}
        {banners?.length === 0 && !editing && (
          <li className="card text-center text-sm text-slate-500">
            No banners yet. Without one, the home page shows the standard BookMarked welcome.
          </li>
        )}
        {banners?.map((b) => (
          <BannerRow key={b.id} b={b} onEdit={() => {
            setMessage(null)
            setEditing(b)
          }} onMessage={setMessage} />
        ))}
      </ul>
    </div>
  )
}

function BannerRow({ b, onEdit, onMessage }) {
  const [remove, { isLoading }] = useDeleteBannerMutation()
  const [confirming, setConfirming] = useState(false)
  const [failed, setFailed] = useState(null)
  const state = bannerState(b)
  return (
    <li className="card flex flex-wrap items-center gap-4">
      <img src={b.imageUrl} alt="" className="h-16 w-36 rounded-md bg-slate-100 object-cover" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{b.title || <span className="text-slate-400">No headline</span>}</p>
        <p className="truncate text-xs text-slate-500">{b.link || 'No link'} · order {b.displayOrder}</p>
        {(b.startsAt || b.endsAt) && (
          <p className="text-xs text-slate-500">
            {b.startsAt ? `From ${formatDateTime(b.startsAt)}` : 'Now'} {b.endsAt ? `until ${formatDateTime(b.endsAt)}` : 'onwards'}
          </p>
        )}
      </div>
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATE_STYLE[state]}`}>{state}</span>
      <div className="flex gap-3 text-sm">
        <button type="button" className="link" onClick={onEdit}>Edit</button>
        {confirming ? (
          <>
            <button type="button" className="font-medium text-red-700 hover:underline" disabled={isLoading}
                    onClick={async () => {
                      try {
                        await remove(b.id).unwrap()
                        onMessage('Banner deleted.')
                      } catch (e) {
                        setConfirming(false)
                        setFailed(parseApiError(e).message)
                      }
                    }}>Delete</button>
            <button type="button" className="text-slate-500" onClick={() => setConfirming(false)}>Keep</button>
          </>
        ) : (
          <button type="button" className="text-red-700 hover:underline" onClick={() => setConfirming(true)}>Delete…</button>
        )}
      </div>
      {failed && <p className="w-full text-sm text-red-700">{failed}</p>}
    </li>
  )
}

function BannerForm({ banner, onClose, onSaved }) {
  const [form, setForm] = useState({
    imageUrl: banner?.imageUrl ?? '',
    title: banner?.title ?? '',
    link: banner?.link ?? '',
    startsAt: toLocalInput(banner?.startsAt),
    endsAt: toLocalInput(banner?.endsAt),
    displayOrder: String(banner?.displayOrder ?? 0),
    active: banner?.active ?? true,
  })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [save, { isLoading }] = useSaveBannerMutation()
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const previewOk = /^https:\/\/\S+$/.test(form.imageUrl.trim())

  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    const found = validateBanner(form)
    setErrors(found)
    if (Object.keys(found).length) return
    try {
      await save({
        id: banner?.id,
        imageUrl: form.imageUrl.trim(),
        title: form.title.trim() || null,
        link: form.link.trim() || null,
        startsAt: fromLocalInput(form.startsAt),
        endsAt: fromLocalInput(form.endsAt),
        displayOrder: Number(form.displayOrder),
        active: form.active,
      }).unwrap()
      onSaved(banner ? 'Banner updated.' : 'Banner added.')
    } catch (err) {
      const parsed = parseApiError(err)
      setErrors(parsed.fieldErrors)
      setError(parsed.message)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="card space-y-4">
      <h2 className="font-semibold">{banner ? 'Edit banner' : 'New banner'}</h2>
      {error && <Alert type="error">{error}</Alert>}
      <TextInput label="Image address" placeholder="https://…" value={form.imageUrl} onChange={set('imageUrl')}
                 error={errors.imageUrl} hint="A wide image works best, about 1600 × 600 pixels." />
      {previewOk && (
        <div className="overflow-hidden rounded-lg bg-slate-100">
          <img src={form.imageUrl.trim()} alt="Preview" className="aspect-[16/6] max-h-56 w-full object-cover" />
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextInput label="Headline (optional)" maxLength={120} value={form.title} onChange={set('title')} error={errors.title} />
        <TextInput label="Link (optional)" placeholder="/books?category=fiction" value={form.link} onChange={set('link')}
                   error={errors.link} />
        <TextInput label="Show from (optional)" type="datetime-local" value={form.startsAt} onChange={set('startsAt')}
                   error={errors.startsAt} />
        <TextInput label="Show until (optional)" type="datetime-local" value={form.endsAt} onChange={set('endsAt')}
                   error={errors.endsAt} />
        <TextInput label="Order" inputMode="numeric" value={form.displayOrder} onChange={set('displayOrder')}
                   error={errors.displayOrder} hint="Lower numbers show first." />
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
          Show on the home page
        </label>
      </div>
      <div className="flex gap-2">
        <SubmitButton loading={isLoading} className="btn-primary">{banner ? 'Save changes' : 'Add banner'}</SubmitButton>
        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
      </div>
    </form>
  )
}
