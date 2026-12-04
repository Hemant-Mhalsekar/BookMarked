import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { makeStore } from '../../app/store'
import { sessionStarted } from '../auth/authSlice'
import HomePage from '../../pages/HomePage'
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

  it('picks books for you from what you bought', async () => {
    stubApi({
      'GET /discover/for-you': [200, { personal: true, picks: [
        { reason: 'More by Ursula Le Guin', book: { id: 9, slug: 'the-lathe-of-heaven', title: 'The Lathe of Heaven', authors: ['Ursula Le Guin'], fromPrice: 350, mrp: 350, discountPercent: 0, avgRating: 0, ratingCount: 0, formats: [], badges: [] } },
      ] }],
    })
    renderAt('/discover', <DiscoverPage />)
    expect(await screen.findByRole('heading', { name: 'Picked for you' })).toBeInTheDocument()
    expect(screen.getByText('more by Ursula Le Guin')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /The Lathe of Heaven/ })).toHaveAttribute('href', '/book/the-lathe-of-heaven')
  })

  it('says when an outside catalogue is down', async () => {
    stubApi({ 'GET /discover/search': [200, { query: 'x', field: 'any', store: [], external: [], unavailable: ['Open Library'] }] })
    renderAt('/discover?q=xyzzy', <DiscoverPage />)
    expect(await screen.findByText(/Open Library didn.t answer/)).toBeInTheDocument()
    expect(screen.getByText(/No books matched/)).toBeInTheDocument()
  })
})

describe('ScanPage', () => {
  const found = {
    isbn13: '9780571258246', isbn10: '0571258247', storeBook: null, unavailable: [],
    external: { sourceLabel: 'Open Library', storeSlug: null, libraryItemId: null, book: { source: 'OPEN_LIBRARY', ref: 'OL1W', title: 'Never Let Me Go', authors: ['Kazuo Ishiguro'], isbn13: '9780571258246' } },
  }

  it('falls back to typing when there is no camera, checks the ISBN and shelves the book', async () => {
    const calls = stubApi({
      'GET /discover/isbn/': [200, found],
      'POST /library/items': [201, { created: true, item: { id: 3 } }],
    })
    renderAt('/discover/scan', <ScanPage />)
    expect(screen.getByText(/couldn.t find a camera/)).toBeInTheDocument()
    expect(screen.getByText('three little tips')).toBeInTheDocument()

    const input = screen.getByLabelText(/Type the ISBN/)
    fireEvent.change(input, { target: { value: '0571258248' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find' }))
    expect(screen.getByText(/isn.t a valid ISBN/)).toBeInTheDocument()

    fireEvent.change(input, { target: { value: '0-571-25824-7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find' }))
    expect(await screen.findByRole('heading', { name: 'Never Let Me Go' })).toBeInTheDocument()
    expect(screen.getByText('found it!')).toBeInTheDocument()
    expect(calls.some((c) => c.path === '/discover/isbn/9780571258246')).toBe(true)
    expect(screen.getByText(/not sold on BookMarked yet/)).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('bm.recentDiscoveries'))[0].title).toBe('Never Let Me Go')

    fireEvent.click(screen.getByRole('button', { name: /on my shelf/ }))
    expect(await screen.findByText('on the shelf it goes')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST').body).toEqual({ isbn: '9780571258246', ownership: 'PHYSICAL', via: 'SCAN' })
    expect(screen.getByRole('link', { name: 'See my shelves' })).toHaveAttribute('href', '/library')
  })

  it('says when the book is already on your shelves', async () => {
    stubApi({ 'GET /discover/isbn/': [200, { ...found, external: { ...found.external, libraryItemId: 8 } }] })
    renderAt('/discover/scan', <ScanPage />)
    fireEvent.change(screen.getByLabelText(/Type the ISBN/), { target: { value: '9780571258246' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find' }))
    expect(await screen.findByText(/Already on your shelves/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /on my shelf/ })).not.toBeInTheDocument()
  })

  it('explains an unknown ISBN', async () => {
    stubApi({ 'GET /discover/isbn/': [404, { error: 'BOOK_NOT_FOUND', message: 'No book found' }] })
    renderAt('/discover/scan', <ScanPage />)
    fireEvent.change(screen.getByLabelText(/Type the ISBN/), { target: { value: '9780571258246' } })
    fireEvent.click(screen.getByRole('button', { name: 'Find' }))
    expect(await screen.findByText(/couldn.t find that ISBN/)).toBeInTheDocument()
  })
})

describe('MyBooks', () => {
  const item = (id, title, status, extra = {}) => ({
    id, status, ownership: 'PHYSICAL', rating: 0, progressPercent: status === 'READING' ? 40 : 0, notes: null,
    finishedAt: status === 'COMPLETED' ? new Date().toISOString() : null, updatedAt: new Date().toISOString(),
    work: { id, title, authors: ['George Eliot'], coverUrl: null, storeSlug: null }, ...extra,
  })
  const items = [
    item(5, 'Middlemarch', 'READING'),
    item(6, 'Silas Marner', 'WANT_TO_READ', { ownership: 'NONE' }),
    item(7, 'Adam Bede', 'COMPLETED', { rating: 4, ownership: 'DIGITAL' }),
  ]

  it('puts books on shelves, opens one and marks it finished', async () => {
    const calls = stubApi({
      'GET /library/items': [200, items],
      'PATCH /library/items/5': [200, { ...items[0], status: 'COMPLETED', progressPercent: 100 }],
    })
    renderAt('/library', <MyBooks />)
    expect(await screen.findByRole('heading', { name: 'Currently reading' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Finished' })).toBeInTheDocument()
    expect(screen.getByText('40%')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /1 of 12 books read/ })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Middlemarch by George Eliot/ }))
    const sheet = screen.getByRole('dialog', { name: 'Middlemarch' })
    expect(within(sheet).getByLabelText('How far in?')).toHaveValue('40')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Finished' }))
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ status: 'COMPLETED' }))
    expect(await within(sheet).findByText('finished!')).toBeInTheDocument()
  })

  it('says when your orders added new books, until you say "Got it"', async () => {
    const fresh = [{ ...items[1], newlyAdded: true, addedVia: 'PURCHASE' }, items[0], items[2]]
    const calls = stubApi({ 'GET /library/items': [200, fresh], 'POST /library/items/seen': [204, {}] })
    renderAt('/library', <MyBooks />)
    expect(await screen.findByText('New book added to your shelves')).toBeInTheDocument()
    expect(screen.getAllByText('Silas Marner').length).toBeGreaterThan(0)
    expect(screen.getByText('new')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/library/items/seen')).toBe(true))
  })

  it('filters by copy and switches to covers', async () => {
    stubApi({ 'GET /library/items': [200, items] })
    renderAt('/library', <MyBooks />)
    await screen.findByRole('heading', { name: 'Currently reading' })
    fireEvent.click(screen.getByRole('button', { name: 'E-books' }))
    expect(screen.queryByRole('button', { name: /^Middlemarch/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Adam Bede/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Covers' }))
    expect(screen.getByText(/Finished · digital copy/)).toBeInTheDocument()
  })

  it('invites a new reader to start their shelves', async () => {
    stubApi({ 'GET /library/items': [200, []] })
    renderAt('/library', <MyBooks />)
    expect(await screen.findByText('Start your shelves.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Scan a barcode' })).toHaveAttribute('href', '/discover/scan')
  })
})

describe('HomePage', () => {
  const book = (id, title) => ({ id, slug: title.toLowerCase().replace(/ /g, '-'), title, authors: ['A. Writer'], fromPrice: 299, mrp: 399, discountPercent: 25, avgRating: 4.5, ratingCount: 12, formats: ['PAPERBACK'], badges: [] })
  const home = {
    banners: [], featured: [book(1, 'Front Table Book')], newArrivals: [book(2, 'Fresh One'), book(3, 'Fresh Two')],
    bestSellers: [], topRated: [book(4, 'Loved One'), book(5, 'Loved Two')], ebooks: [],
  }

  it('shows mood shelves whose books turn over, and a surprise pick', async () => {
    stubApi({ 'GET /home': [200, home] })
    renderAt('/', <HomePage />, { signedIn: false })
    expect(await screen.findByRole('button', { name: "Readers' favourites" })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: 'Read tonight' })).not.toBeInTheDocument()

    const turn = screen.getByRole('button', { name: /^Loved One by A. Writer/ })
    fireEvent.click(turn)
    expect(turn).toHaveAttribute('aria-expanded', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Just arrived' }))
    expect(screen.getByRole('button', { name: /^Fresh One/ })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Surprise me' }))
    expect(screen.getByRole('region', { name: 'Surprise pick' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Front Table Book', level: 2 })).toBeInTheDocument()
  })

  it('dims the lamp', async () => {
    stubApi({ 'GET /home': [200, home] })
    renderAt('/', <HomePage />, { signedIn: false })
    fireEvent.click(screen.getByRole('button', { name: 'Dim the lamp' }))
    expect(screen.getByRole('button', { name: 'Switch the lamp on' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('Book Finder links', () => {
  it('carry the title and the first author', async () => {
    const { finderLink } = await import('./discoverApi')
    expect(finderLink('Moby-Dick', ['Herman Melville', 'Someone'])).toBe('/discover/finder?title=Moby-Dick&author=Herman+Melville')
    expect(finderLink('Emma', [])).toBe('/discover/finder?title=Emma')
  })
})
