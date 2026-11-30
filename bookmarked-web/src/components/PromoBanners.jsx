import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

const ROTATE_MS = 7000

function BannerLink({ link, children, className }) {
  if (link.startsWith('/')) return <Link to={link} className={className}>{children}</Link>
  return <a href={link} className={className} rel="noopener noreferrer">{children}</a>
}

/**
 * Admin-managed banners as a mustard promotion band: the image in a framed panel,
 * the headline in Playfair and an "Explore" button. Several rotate every 7 seconds
 * (paused while hovered or focused, and not at all for people who prefer reduced motion).
 */
export default function PromoBanners({ banners }) {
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
    <section className="bg-mustard text-mustard-ink" aria-roledescription="carousel" aria-label="Promotions"
             onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
             onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 py-12 sm:px-8 md:grid-cols-[1.1fr_1fr] md:py-16">
        <div className="rotate-[-1deg] rounded-xl bg-paper-card p-3 shadow-lg">
          <img key={current.id} src={current.imageUrl} alt={current.title ?? ''}
               className="aspect-[16/9] w-full rounded-lg object-cover" />
        </div>
        <div className="text-center md:text-left">
          <p className="eyebrow text-mustard-ink/70">From the shop</p>
          {current.title && (
            <h2 className="mt-3 font-serif text-3xl font-medium leading-tight tracking-tight sm:text-5xl">{current.title}</h2>
          )}
          {current.link && (
            <BannerLink link={current.link} className="btn-primary mt-8">Explore</BannerLink>
          )}
          {count > 1 && (
            <div className="mt-8 flex justify-center gap-2 md:justify-start" role="tablist" aria-label="Choose a promotion">
              {banners.map((b, i) => (
                <button key={b.id} type="button" role="tab" aria-selected={i === index}
                        aria-label={`Promotion ${i + 1} of ${count}`} onClick={() => setIndex(i)}
                        className={`h-1.5 rounded-full transition-all ${i === index ? 'w-8 bg-mustard-ink' : 'w-4 bg-mustard-ink/30 hover:bg-mustard-ink/60'}`} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
