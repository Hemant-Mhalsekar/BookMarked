import { Link } from 'react-router-dom'
import { BRAND } from '../brand'
import { useCategoriesQuery } from '../features/catalog/catalogApi'
import { Wordmark } from './Logo'

/** Site footer: what BookMarked is, the main links, the top categories. */
export default function Footer() {
  const { data: categories = [] } = useCategoriesQuery()
  return (
    <footer className="relative mt-16 border-t border-line bg-paper">
      <div className="absolute right-0 top-0 flex flex-col items-end" aria-hidden="true">
        <span className="block h-2.5 w-24 bg-mustard sm:w-32" />
        <span className="block h-2.5 w-16 bg-coral sm:w-24" />
        <span className="block h-2.5 w-8 bg-plum sm:w-12" />
      </div>
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-10 px-4 py-14 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="col-span-2 max-w-sm md:col-span-1">
          <Wordmark />
          <p className="mt-4 text-[13px] leading-relaxed text-muted">
            {BRAND.tagline} Paperbacks and hardcovers delivered across India, and e-books you can read right in your browser.
          </p>
        </div>
        <FooterColumn title="Shop" links={[
          ['/books', 'All books'],
          ['/books?sort=newest', 'New arrivals'],
          ['/books?format=EBOOK', 'E-books'],
          ['/books?sort=rating&minRating=4', 'Top rated'],
        ]} />
        <FooterColumn title="Your account" links={[
          ['/stack', BRAND.cart],
          ['/bookmarks', BRAND.wishlist],
          ['/library', BRAND.library],
          ['/orders', 'Orders'],
        ]} />
        <FooterColumn title="Categories"
                      links={categories.slice(0, 5).map((c) => [`/books?category=${c.slug}`, c.name])} />
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-2 border-t border-line px-4 py-6 text-xs text-muted sm:px-8">
        <span>© {new Date().getFullYear()} {BRAND.name}. Payments run in Razorpay test mode.</span>
        <span>Printed editions &amp; e-books</span>
      </div>
    </footer>
  )
}

function FooterColumn({ title, links }) {
  if (!links.length) return <div />
  return (
    <div>
      <h3 className="text-[13px] font-medium text-ink">{title}</h3>
      <ul className="mt-4 space-y-2.5 text-[13px] text-muted">
        {links.map(([to, label]) => (
          <li key={to}><Link to={to} className="transition-colors hover:text-ink">{label}</Link></li>
        ))}
      </ul>
    </div>
  )
}
