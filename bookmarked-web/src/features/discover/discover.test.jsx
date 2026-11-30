import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { makeStore } from '../../app/store'
import { sessionStarted } from '../auth/authSlice'
import MyBooks from '../library/MyBooks'
import AddToLibrary from './AddToLibrary'
import DiscoverPage from './DiscoverPage'
import ScanPage from './ScanPage'

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const reader = { id: 7, fullName: 'Asha', accountType: 'CUSTOMER', role: 'CUSTOMER', permissions: [] }

/** Records every request and answers from `routes` (first matching "METHOD /path" prefix wins). */
function stubApi(routes) {
  const calls = []
  vi.stubGlobal('fetch', vi.fn(async (input) => {
    const req = input instanceof Request ? input : new Request(input)
    const url = new URL(req.url)
    const body = req.method === 'GET' ? null : await req.clone().json().catch(() => null)
    calls.push({ method: req.method, path: url.pathname.replace(/^\/api/, ''), params: url.searchParams, body })
    const key = Object.keys(routes).find((k) => `${req.method} ${url.pathname.replace(/^\/api/, '')}`.startsWith(k))
    return key ? json(...routes[key]) : json(200, [])
  }))
  return calls
}

function renderAt(path, element, { signedIn = true } = {}) {
  const store = makeStore()
  if (signedIn) store.dispatch(sessionStarted({ accessToken: 't', user: reader }))
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="*" element={element} />
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('AddToLibrary', () => {
  it('sends guests to log in', () => {
    stubApi({})
    renderAt('/discover', <AddToLibrary target={{ isbn: '9780571258246' }} />, { signedIn: false })
    fireEvent.click(screen.getByRole('button', { name: 'Add to My Library' }))
    expect(screen.getByText('Login page')).toBeInTheDocument()
  })

  it('adds with the chosen ownership and says so', async () => {
    const calls = stubApi({ 'POST /library/items': [201, { created: true, item: { id: 3 } }] })
    renderAt('/discover', <AddToLibrary target={{ isbn: '9780571258246' }} via="SCAN" />)
    fireEvent.click(screen.getByRole('button', { name: 'Add to My Library' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'I own it: paper copy' }))
    expect(await screen.findByText(/Added · I own it: paper copy/)).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST').body).toEqual({ isbn: '9780571258246', ownership: 'PHYSICAL', via: 'SCAN' })
  })

  it('shows books already in the library', () => {
    stubApi({})
    renderAt('/discover', <AddToLibrary target={{ bookId: 1 }} libraryItemId={9} />)
    expect(screen.getByRole('link', { name: /In your library/ })).toHaveAttribute('href', '/library')
  })
})

describe('DiscoverPage', () => {
  it('splits shop results from outside ones and credits Google', async () => {
    stubApi({
      'GET /discover/search': [200, {
        query: 'dune', field: 'any', externalSource: 'GOOGLE_BOOKS', unavailable: [],
        store: [{ libraryItemId: null, book: { id: 1, slug: 'dune', title: 'Dune', authors: ['Frank Herbert'], fromPrice: 499, mrp: 499, discountPercent: 0, avgRating: 0, ratingCount: 0, formats: [], badges: [] } }],
        external: [{ sourceLabel: 'Google Books', storeSlug: null, libraryItemId: 4, book: { source: 'GOOGLE_BOOKS', ref: 'abcdef12', title: 'Dune Messiah', authors: ['Frank Herbert'], infoUrl: 'https://books.google.com/x' } }],
      }],
    })
    renderAt('/discover?q=dune&field=any', <DiscoverPage />)
    expect(await screen.findByRole('heading', { name: 'In the BookMarked shop' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Found elsewhere' })).toBeInTheDocument()
    expect(screen.getByText('Powered by Google')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Dune Messiah' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /View on Google Books/ })).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByRole('link', { name: /In your library/ })).toBeInTheDocument()
  })

  it('says when an outside catalogue is down', async () => {
    stubApi({ 'GET /discover/search': [200, { query: 'x', field: 'any', store: [], external: [], unavailable: ['Open Library'] }] })
    renderAt('/discover?q=xyzzy', <DiscoverPage />)
    expect(await screen.findByText(/Open Library didn.t answer/)).toBeInTheDocument()
    expect(screen.getByText(/No books matched/)).toBeInTheDocument()
  })
})

describe('ScanPage', () => {
  it('falls back to typing when there is no camera, and checks the ISBN', async () => {
    const calls = stubApi({
      'GET /discover/isbn/': [200, {
        isbn13: '9780571258246', isbn10: '0571258247', storeBook: null, unavailable: [],
        external: { sourceLabel: 'Open Library', storeSlug: null, libraryItemId: null, book: { source: 'OPEN_LIBRARY', ref: 'OL1W', title: 'Never Let Me Go', authors: ['Kazuo Ishiguro'], isbn13: '9780571258246' } },
      }],
    })
    renderAt('/discover/scan', <ScanPage />)
    expect(screen.getByText(/couldn.t find a camera/)).toBeInTheDocument()

    const input = screen.getByLabelText('ISBN')
    fireEvent.change(input, { target: { value: '0571258248' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find' }))
    expect(screen.getByText(/isn.t a valid ISBN/)).toBeInTheDocument()

    fireEvent.change(input, { target: { value: '0-571-25824-7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find' }))
    expect(await screen.findByRole('heading', { name: 'Never Let Me Go' })).toBeInTheDocument()
    expect(calls.some((c) => c.path === '/discover/isbn/9780571258246')).toBe(true)
    expect(screen.getByText('Not sold on BookMarked yet.')).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('bm.recentDiscoveries'))[0].title).toBe('Never Let Me Go')
  })

  it('explains an unknown ISBN', async () => {
    stubApi({ 'GET /discover/isbn/': [404, { error: 'BOOK_NOT_FOUND', message: 'No book found' }] })
    renderAt('/discover/scan', <ScanPage />)
    fireEvent.change(screen.getByLabelText('ISBN'), { target: { value: '9780571258246' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find' }))
    expect(await screen.findByText(/couldn.t find that ISBN/)).toBeInTheDocument()
  })
})

describe('MyBooks', () => {
  const item = {
    id: 5, status: 'READING', ownership: 'PHYSICAL', rating: 4, progressPercent: 40,
    work: { id: 2, title: 'Middlemarch', authors: ['George Eliot'], coverUrl: null, storeSlug: null },
  }
  const stats = { total: 1, unread: 0, wantToRead: 0, reading: 1, completed: 0, skipped: 0, physical: 1, digital: 0, both: 0 }

  it('filters by shelf and updates status', async () => {
    const calls = stubApi({
      'GET /library/items/stats': [200, stats],
      'GET /library/items': [200, [item]],
      'PATCH /library/items/5': [200, { ...item, status: 'COMPLETED' }],
    })
    renderAt('/library', <MyBooks />)
    expect(await screen.findByRole('heading', { name: 'Middlemarch' })).toBeInTheDocument()
    expect(screen.getByText('40% read')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Currently reading' }))
    await waitFor(() => expect(calls.some((c) => c.path === '/library/items' && c.params.get('status') === 'READING')).toBe(true))

    fireEvent.change(screen.getByLabelText('Reading status for Middlemarch'), { target: { value: 'COMPLETED' } })
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ status: 'COMPLETED' }))
  })

  it('invites a new reader to start a shelf', async () => {
    stubApi({ 'GET /library/items/stats': [200, { ...stats, total: 0, reading: 0, physical: 0 }], 'GET /library/items': [200, []] })
    renderAt('/library', <MyBooks />)
    expect(await screen.findByText('Start your shelf.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Scan a barcode' })).toHaveAttribute('href', '/discover/scan')
  })
})
