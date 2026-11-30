import { coverColours } from '../../../utils/coverColours'

/*
 * StPageFlip moves plain DOM elements, not React components, so the pages are built
 * here by hand. Text always goes in with textContent (never innerHTML) because titles
 * come from the catalogue.
 */

function el(tag, className, style) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (style) Object.assign(node.style, style)
  return node
}

/** The front board: the real cover if the book has one, otherwise a printed cloth cover. */
export function frontCover({ title, authors, coverUrl }) {
  const { bg, fg, ribbon } = coverColours(title ?? '')
  const root = el('div', 'bm-hardcover', { backgroundColor: bg, color: fg })
  root.setAttribute('data-density', 'hard')
  if (coverUrl) {
    const img = el('img', 'bm-hardcover__img')
    img.src = coverUrl
    img.alt = `Cover of ${title}`
    img.draggable = false
    img.addEventListener('error', () => img.remove())
    root.appendChild(img)
  }
  const frame = el('div', 'bm-hardcover__frame')
  const ribbonEl = el('span', 'bm-hardcover__ribbon', { background: ribbon })
  const name = el('p', 'bm-hardcover__title')
  name.textContent = title ?? ''
  const by = el('p', 'bm-hardcover__author')
  by.textContent = (authors ?? []).join(', ')
  frame.append(ribbonEl, name, by)
  root.appendChild(frame)
  return root
}

/** The back board, stamped with the shop's mark. */
export function backCover({ title }) {
  const { bg, fg } = coverColours(title ?? '')
  const root = el('div', 'bm-hardcover bm-hardcover--back', { backgroundColor: bg, color: fg })
  root.setAttribute('data-density', 'hard')
  const frame = el('div', 'bm-hardcover__frame bm-hardcover__frame--center')
  const mark = el('span', 'bm-hardcover__mark')
  const name = el('p', 'bm-hardcover__brand')
  name.textContent = 'BookMarked.'
  const line = el('p', 'bm-hardcover__line')
  line.textContent = 'Books worth coming back to.'
  frame.append(mark, name, line)
  root.appendChild(frame)
  return root
}

/** A blank endpaper so the back cover always lands on the outside. */
export function endpaper() {
  const root = el('div', 'bm-page bm-page--endpaper')
  root.setAttribute('data-density', 'soft')
  const texture = el('div', 'bm-paper-texture')
  texture.setAttribute('aria-hidden', 'true')
  root.appendChild(texture)
  return root
}

/** One inside page: the rendered PDF image, a paper texture on top, and loading / error states. */
export function pageSlot(pageNumber, { src, singlePage, onRetry }) {
  const root = el('div', `bm-page${singlePage ? ' bm-page--single' : ''}`)
  root.setAttribute('data-density', 'soft')
  root.setAttribute('data-page', String(pageNumber))

  const img = el('img', 'bm-page__img')
  img.alt = `Page ${pageNumber}`
  img.decoding = 'sync'
  img.draggable = false
  img.style.opacity = src ? '1' : '0'
  if (src) img.src = src

  const texture = el('div', 'bm-paper-texture')
  texture.setAttribute('aria-hidden', 'true')

  const loader = el('div', 'bm-page__state')
  loader.style.display = src ? 'none' : 'flex'
  const num = el('span', 'bm-page__num')
  num.textContent = String(pageNumber)
  const wait = el('span', 'bm-page__hint')
  wait.textContent = 'turning to this page…'
  loader.append(num, wait)

  const errorBox = el('div', 'bm-page__state bm-page__state--error')
  errorBox.style.display = 'none'
  const msg = el('p', 'bm-page__hint')
  msg.textContent = `Page ${pageNumber} didn't load.`
  const retry = el('button', 'bm-page__retry')
  retry.type = 'button'
  retry.textContent = 'Try again'
  retry.addEventListener('click', (e) => {
    e.stopPropagation()
    onRetry?.()
  })
  errorBox.append(msg, retry)

  root.append(img, texture, loader, errorBox)
  return { root, img, loader, errorBox }
}
