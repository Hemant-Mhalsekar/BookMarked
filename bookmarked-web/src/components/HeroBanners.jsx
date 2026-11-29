import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

const ROTATE_MS = 6000

/** Internal paths use the router; https links open normally. */
function BannerLink({ link, children, className }) {
  if (!link) return <div className={className}>{children}</div>
  if (link.startsWith('/')) return <Link to={link} className={className}>{children}</Link>
  return <a href={link} className={className} rel="noopener noreferrer">{children}</a>
}

/**
 * Hero banners: one at a time, rotating every 6 seconds (paused while hovered or
 * focused, and not at all for people who prefer reduced motion), with dots to pick one.
 */
export default function HeroBanners({ banners }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = banners.length
  const current = banners[Math.min(index, count - 1)]

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (count < 2 || paused || reduce) return undefined
    const t = setInterval(() => setIndex((i) => (i + 1) % count), ROTATE_MS)
    return () => clearInterval(t)
  }, [count, paused])

  if (!current) return null
  return (
    <section className="relative bg-slate-900" aria-roledescription="carousel" aria-label="Highlights"
             onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
             onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <BannerLink link={current.link} className="group block">
        <div className="relative mx-auto aspect-[16/7] max-h-[420px] w-full max-w-6xl overflow-hidden sm:aspect-[16/6]">
          <img key={current.id} src={current.imageUrl} alt={current.title ?? ''}
               className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.01]" />
          {current.title && (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-6 pb-6 pt-16">
              <p className="max-w-2xl text-xl font-bold text-white sm:text-3xl">{current.title}</p>
            </div>
          )}
        </div>
      </BannerLink>
      {count > 1 && (
        <div className="absolute bottom-3 right-4 flex gap-2" role="tablist" aria-label="Choose a banner">
          {banners.map((b, i) => (
            <button key={b.id} type="button" role="tab" aria-selected={i === index} aria-label={`Banner ${i + 1} of ${count}`}
                    onClick={() => setIndex(i)}
                    className={`h-2.5 rounded-full transition-all ${i === index ? 'w-6 bg-white' : 'w-2.5 bg-white/50 hover:bg-white/80'}`} />
          ))}
        </div>
      )}
    </section>
  )
}
