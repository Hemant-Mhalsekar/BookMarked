import { Link } from 'react-router-dom'
import { BRAND } from '../brand'
import { useCategoriesQuery } from '../features/catalog/catalogApi'

/** Site footer: what BookMarked is, the main links, the top categories. */
export default function Footer() {
  const { data: categories = [] } = useCategoriesQuery()
  return (
    <footer className="mt-20 bg-ink text-[#D9CDB8]">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-10 px-4 py-14 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="col-span-2 max-w-sm md:col-span-1">
          <p className="font-serif text-2xl font-semibold text-paper-card">BookMarked.</p>
          <p className="mt-1 font-hand text-2xl text-mustard">{BRAND.tagline}</p>
          <p className="mt-3 text-[13px] leading-relaxed">
            Paperbacks and hardcovers delivered across India, e-books you can read right in your browser, and a shelf
            of your own for every book you read.
          </p>
        </div>
        <FooterColumn title="Shop" links={[
          ['/books', 'All books'],
          ['/books?sort=newest', 'New arrivals'],
          ['/books?format=EBOOK', 'E-books'],
          ['/discover', 'Discover'],
        ]} />
        <FooterColumn title="Your corner" links={[
          ['/library', BRAND.library],
          ['/bookmarks', BRAND.wishlist],
          ['/stack', BRAND.cart],
          ['/orders', 'Orders'],
        ]} />
        <FooterColumn title="Shelves"
                      links={categories.slice(0, 5).map((c) => [`/books?category=${c.slug}`, c.name])} />
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-2 border-t border-white/10 px-4 py-6 text-xs sm:px-8">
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
      <h3 className="text-[13px] font-semibold text-paper-card">{title}</h3>
      <ul className="mt-4 space-y-2.5 text-[13px]">
        {links.map(([to, label]) => (
          <li key={to}><Link to={to} className="transition-colors hover:text-mustard">{label}</Link></li>
        ))}
      </ul>
    </div>
  )
}
