import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { makeStore } from '../../app/store'
import BooksPage from './BooksPage'

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const categories = [
  { id: 1, name: 'Fiction', slug: 'fiction', children: [{ id: 2, name: 'Fantasy', slug: 'fantasy', children: [] }] },
  { id: 3, name: 'History', slug: 'history', children: [] },
]
const page = { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }

function Where() {
  const loc = useLocation()
  return <output data-testid="where">{loc.search}</output>
}

function renderAt(path) {
  const searches = []
  vi.stubGlobal('fetch', vi.fn(async (input) => {
    const url = new URL((input instanceof Request ? input : new Request(input)).url)
    if (url.pathname.endsWith('/categories')) return json(200, categories)
    if (url.pathname.endsWith('/books')) { searches.push(url.searchParams); return json(200, { ...page, totalElements: 7 }) }
    return json(200, [])
  }))
  render(
    <Provider store={makeStore()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="*" element={<><BooksPage /><Where /></>} /></Routes>
      </MemoryRouter>
    </Provider>,
  )
  return searches
}

afterEach(() => vi.unstubAllGlobals())

describe('BooksPage filters', () => {
  it('filters with chips, shows sub-shelves and removable filter chips', async () => {
    const searches = renderAt('/books')
    const sidebar = screen.getByRole('complementary', { name: 'Filters' })
    fireEvent.click(await within(sidebar).findByRole('button', { name: 'Fiction' }))
    expect(screen.getByTestId('where')).toHaveTextContent('category=fiction')
    expect(within(sidebar).getByRole('button', { name: 'Fiction' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Fantasy' }))
    expect(screen.getByTestId('where')).toHaveTextContent('category=fantasy')
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Under ₹300' }))
    fireEvent.click(within(sidebar).getByRole('switch'))
    await waitFor(() => expect(searches.at(-1).get('maxPrice')).toBe('300'))

    const active = screen.getByLabelText('Active filters')
    fireEvent.click(within(active).getByRole('button', { name: /Fantasy/ }))
    expect(screen.getByTestId('where')).not.toHaveTextContent('category')
    fireEvent.click(within(active).getByRole('button', { name: 'Clear all' }))
    expect(screen.getByTestId('where')).toHaveTextContent('')
  })

  it('opens the filter sheet on small screens', async () => {
    renderAt('/books?format=EBOOK')
    fireEvent.click(screen.getByRole('button', { name: /Filters/ }))
    const sheet = screen.getByRole('dialog', { name: 'Filters' })
    expect(within(sheet).getByRole('button', { name: 'E-book' })).toHaveAttribute('aria-pressed', 'true')
    expect(await within(sheet).findByRole('button', { name: 'Show 7 books' })).toBeInTheDocument()
    fireEvent.click(within(sheet).getByRole('button', { name: 'Show 7 books' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
