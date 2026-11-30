import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { PageFlip } from 'page-flip/dist/js/page-flip.module.js'
import { Spinner } from '../../../components/ui'
import { backCover, endpaper, frontCover, pageSlot } from './pageElements'
import { openBook } from './openBook'
import { pageGeometry, pageWindow } from './pdfPages'
import { pageSounds } from './pageSounds'

/**
 * A PDF or a CBZ comic as a real book: hard covers, pages that curl when you drag a corner (or turn
 * with a click, the arrow keys or the scrubber), and a two-page spread on wide screens.
 * Pages are painted lazily around where you are, so long books open quickly.
 *
 * onFlip({ page, visiblePages, isFrontCover, isBackCover, orientation, totalPages }) fires on every turn.
 */
const FlipBook = forwardRef(function FlipBook({ file, title, authors, coverUrl, initialPage = 1, singlePage, narrow = false, zoomed, curl, onFlip, onTotal, onShape }, ref) {
  const hostRef = useRef(null)
  const flipRef = useRef(null)
  const pdfRef = useRef(null)
  const slotsRef = useRef(new Map())
  const pageRef = useRef(Math.max(1, initialPage || 1))
  const zoomRef = useRef(zoomed)
  zoomRef.current = zoomed
  const singleRef = useRef(singlePage)
  singleRef.current = singlePage
  const onFlipRef = useRef(onFlip)
  onFlipRef.current = onFlip
  const onTotalRef = useRef(onTotal)
  onTotalRef.current = onTotal
  const onShapeRef = useRef(onShape)
  onShapeRef.current = onShape

  const [ready, setReady] = useState(false)
  const [error, setError] = useState(null)
  const [total, setTotal] = useState(0)
  const [reload, setReload] = useState(0)

  const paint = useCallback(async (center, count) => {
    const pdf = pdfRef.current
    if (!pdf || count <= 0) return
    // let go of far-away pages to keep memory bounded
    for (const [n, slot] of slotsRef.current.entries()) {
      if (Math.abs(n - center) > 8 && slot.img.getAttribute('src')) {
        slot.img.removeAttribute('src')
        slot.img.style.opacity = '0'
        slot.loader.style.display = 'flex'
      }
    }
    for (const n of pageWindow(center, count, 3)) {
      const slot = slotsRef.current.get(n)
      if (!slot) continue
      slot.errorBox.style.display = 'none'
      try {
        const url = await pdf.render(n, { zoom: zoomRef.current ? 1.5 : 1, singlePage: singleRef.current })
        if (pdfRef.current !== pdf) return
        if (slot.img.src !== url) slot.img.src = url
        slot.img.style.opacity = '1'
        slot.loader.style.display = 'none'
      } catch {
        if (pdfRef.current !== pdf) return
        slot.loader.style.display = 'none'
        slot.errorBox.style.display = 'flex'
      }
    }
  }, [])

  // sharper pages when enlarged
  useEffect(() => {
    if (ready) paint(pageRef.current, total)
  }, [zoomed, ready, total, paint])

  // StPageFlip only measures itself on window resizes; Enlarged and the book's shape change
  // its width without one
  useEffect(() => {
    const host = hostRef.current
    if (!host || typeof ResizeObserver === 'undefined') return undefined
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        try {
          flipRef.current?.update()
        } catch {
          // not laid out yet
        }
      })
    })
    observer.observe(host)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    const host = hostRef.current
    const slots = slotsRef.current
    if (!host) return undefined
    let disposed = false
    setReady(false)
    setError(null)

    const mount = async () => {
      host.innerHTML = ''
      slots.clear()
      let pdf = null
      let count
      let aspect
      try {
        const opened = await openBook(file)
        pdf = opened.pages
        count = opened.count
        aspect = await pdf.aspectRatio(1)
      } catch {
        await pdf?.close()
        if (!disposed) setError('We couldn’t open this book. The reading link may have expired; reload the page to try again.')
        return
      }
      if (disposed) {
        await pdf.close()
        return
      }
      pdfRef.current = pdf
      setTotal(count)
      onTotalRef.current?.(count)
      onShapeRef.current?.(aspect)

      const start = Math.max(1, Math.min(count, pageRef.current))
      // paint the opening pages before the book appears, so it never opens blank
      const opening = new Map()
      for (const n of pageWindow(start, count, 1)) {
        try {
          opening.set(n, await pdf.render(n, { zoom: zoomRef.current ? 1.5 : 1, singlePage }))
        } catch {
          // shown with a retry button on the page
        }
        if (disposed) return
      }

      const stage = document.createElement('div')
      stage.className = 'h-full w-full'
      host.appendChild(stage)

      const pages = [frontCover({ title, authors, coverUrl })]
      for (let n = 1; n <= count; n += 1) {
        const slot = pageSlot(n, { src: opening.get(n), singlePage, onRetry: () => paint(n, count) })
        slots.set(n, slot)
        pages.push(slot.root)
      }
      // with a front cover shown alone, an even number of sheets keeps the back cover outside
      if (count % 2 === 1) pages.push(endpaper())
      const backIndex = pages.length
      pages.push(backCover({ title }))

      const g = pageGeometry({ aspectRatio: aspect, singlePage, narrow })
      const flip = new PageFlip(stage, {
        width: g.width,
        height: g.height,
        size: 'stretch',
        minWidth: g.minWidth,
        maxWidth: g.maxWidth,
        minHeight: g.minHeight,
        maxHeight: g.maxHeight,
        drawShadow: true,
        maxShadowOpacity: 0.5,
        showCover: true,
        usePortrait: true,
        mobileScrollSupport: false,
        flippingTime: curl ? 820 : 120,
        startPage: start,
        showPageCorners: true,
      })
      flipRef.current = flip

      const emit = (index, sound) => {
        if (disposed) return
        const orientation = flip.getOrientation() || (singlePage ? 'portrait' : 'landscape')
        const isFrontCover = index === 0
        const isBackCover = index >= backIndex
        const page = isFrontCover ? 1 : isBackCover ? count : Math.min(count, index)
        pageRef.current = page
        const visiblePages = []
        if (!isFrontCover && !isBackCover) {
          visiblePages.push(page)
          if (orientation === 'landscape' && page + 1 <= count) visiblePages.push(page + 1)
        }
        if (sound) {
          if (isFrontCover || isBackCover) pageSounds.coverThud()
          else pageSounds.pageTurn()
        }
        paint(page, count)
        onFlipRef.current?.({ page, visiblePages, isFrontCover, isBackCover, orientation, totalPages: count })
      }

      flip.on('flip', (e) => emit(Number(e.data) || 0, true))
      flip.on('changeState', (e) => e.data === 'user_fold' && pageSounds.rustle())
      flip.on('changeOrientation', () => emit(flip.getCurrentPageIndex(), false))
      flip.loadFromHTML(pages)

      if (!disposed) {
        setReady(true)
        emit(start, false)
      }
    }

    mount()

    return () => {
      disposed = true
      try {
        flipRef.current?.destroy()
      } catch {
        // already gone
      }
      flipRef.current = null
      pdfRef.current?.close()
      pdfRef.current = null
      slots.clear()
      host.innerHTML = ''
    }
    // rebuilt only for a new file, a new layout, the curl setting or a retry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, singlePage, narrow, curl, reload])

  useImperativeHandle(ref, () => ({
    next: () => flipRef.current?.flipNext('top'),
    prev: () => flipRef.current?.flipPrev('top'),
    goTo: (page) => {
      const flip = flipRef.current
      if (!flip || !total) return
      const target = Math.max(1, Math.min(total, page))
      if (curl) flip.flip(target, 'top')
      else flip.turnToPage(target)
    },
  }), [total, curl])

  if (error) {
    return (
      <div className="mx-auto flex min-h-[420px] max-w-md flex-col items-center justify-center gap-3 rounded-xl border border-[var(--r-line)] bg-[var(--r-card)] p-8 text-center">
        <p className="font-serif text-2xl">This book wouldn’t open.</p>
        <p className="text-sm text-[var(--r-ink2)]">{error}</p>
        <button type="button" onClick={() => setReload((n) => n + 1)} className="btn-primary mt-2">Try again</button>
      </div>
    )
  }

  return (
    <div className="relative flex w-full items-center justify-center">
      {!ready && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 text-[var(--r-ink2)]">
          <Spinner className="h-7 w-7" />
          <p className="font-hand text-2xl">opening the book…</p>
        </div>
      )}
      <div ref={hostRef} className={`mx-auto w-full select-none ${singlePage ? 'bm-single-host' : ''} ${zoomed ? '' : singlePage ? 'max-w-[700px]' : 'max-w-[1040px]'}`}
           style={{ minHeight: 260 }} />
    </div>
  )
})

export default FlipBook
