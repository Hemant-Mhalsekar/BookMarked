import { forwardRef, useEffect, useImperativeHandle } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import BookReader from './BookReader'
import { pageGeometry, pageWindow } from './pdfPages'
import { readPrefs } from './readerPrefs'

// the real FlipBook needs pdf.js and a canvas; this one opens "on page 4 of 12"
const handle = { next: vi.fn(), prev: vi.fn(), goTo: vi.fn() }
vi.mock('./FlipBook', () => ({
  default: forwardRef(function FakeBook({ onFlip }, ref) {
    useImperativeHandle(ref, () => handle)
    useEffect(() => {
      onFlip({ page: 4, visiblePages: [4, 5], isFrontCover: false, isBackCover: false, orientation: 'landscape', totalPages: 12 })
    }, [onFlip])
    return <div data-testid="book" />
  }),
}))

afterEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})

describe('page helpers', () => {
  it('keeps a window of pages around the current one', () => {
    expect(pageWindow(1, 10, 3)).toEqual([1, 2, 3, 4])
    expect(pageWindow(9, 10, 2)).toEqual([7, 8, 9, 10])
    expect(pageWindow(5, 0)).toEqual([])
  })
  it('sizes pages from the PDF shape, within limits', () => {
    expect(pageGeometry({ aspectRatio: 0.75, singlePage: true }).height).toBe(880)
    expect(pageGeometry({ aspectRatio: 5, singlePage: false }).height).toBe(Math.round(520 / 1.45))
    expect(pageGeometry({ aspectRatio: NaN, singlePage: false }).width).toBe(520)
  })
  it('reads saved preferences safely', () => {
    localStorage.setItem('bm.readerPrefs', JSON.stringify({ surface: 'night', texture: 'bogus', textureStrength: 900 }))
    expect(readPrefs()).toMatchObject({ surface: 'night', texture: 'grain', textureStrength: 100, curl: true })
    localStorage.setItem('bm.readerPrefs', '{not json')
    expect(readPrefs().surface).toBe('paper')
  })
})

describe('BookReader', () => {
  const setup = (bookmarks) => {
    const onPageChange = vi.fn()
    render(<BookReader file="/f.pdf" title="Middlemarch" onBack={vi.fn()} onPageChange={onPageChange} bookmarks={bookmarks} />)
    return { onPageChange }
  }

  it('shows where you are, turns pages and reports progress', () => {
    const { onPageChange } = setup()
    expect(screen.getByText('Pages 4–5 of 12')).toBeInTheDocument()
    expect(onPageChange).toHaveBeenCalledWith(4, 12)
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(handle.next).toHaveBeenCalled()
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(handle.prev).toHaveBeenCalled()
    const scrub = screen.getByRole('slider', { name: 'Jump to page' })
    fireEvent.change(scrub, { target: { value: '9' } })
    fireEvent.pointerUp(scrub)
    expect(handle.goTo).toHaveBeenCalledWith(9)
  })

  it('bookmarks the page and lists bookmarks', () => {
    const add = vi.fn()
    const remove = vi.fn()
    setup({ items: [{ id: 1, page: 2, label: 'Page 2' }], add, remove })
    fireEvent.click(screen.getByRole('button', { name: 'Bookmark this page' }))
    expect(add).toHaveBeenCalledWith(4)
    fireEvent.click(screen.getByRole('button', { name: 'Bookmarks (1)' }))
    const panel = screen.getByRole('dialog', { name: 'Bookmarks' })
    fireEvent.click(within(panel).getByRole('button', { name: /Page 2/ }))
    expect(handle.goTo).toHaveBeenCalledWith(2)
  })

  it('remembers the background you pick', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Reading settings' }))
    const panel = screen.getByRole('dialog', { name: 'Reading settings' })
    fireEvent.click(within(panel).getByRole('radio', { name: /Night/ }))
    expect(JSON.parse(localStorage.getItem('bm.readerPrefs')).surface).toBe('night')
    fireEvent.click(within(panel).getByRole('switch', { name: 'Page-turn sound' }))
    expect(JSON.parse(localStorage.getItem('bm.readerPrefs')).sound).toBe(false)
  })
})
