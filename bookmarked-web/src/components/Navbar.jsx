import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { selectUser } from '../features/auth/authSlice'
import { useLogoutMutation } from '../features/auth/authApi'
import { BRAND } from '../brand'
import { useStack } from '../features/stack/useStack'
import NotificationBell from '../features/notifications/NotificationBell'
import { Wordmark } from './Logo'
import SearchBox from './SearchBox'

const navLink = ({ isActive }) =>
  `whitespace-nowrap rounded-sm border-b-2 py-1 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-paper-card ${isActive
    ? 'border-coral text-coral-deep'
    : 'border-transparent text-ink/80 hover:text-coral'}`

const StackIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M4 7h16M5 12h14M6 17h12" strokeLinecap="round" />
  </svg>
)

export default function Navbar() {
  const user = useSelector(selectUser)
  const [logout, { isLoading }] = useLogoutMutation()
  const [accountOpen, setAccountOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const stack = useStack()
  const accountRef = useRef(null)
  const customer = !!user && user.accountType !== 'STAFF'
  const staff = user?.accountType === 'STAFF'

  // a new page closes both menus
  useEffect(() => {
    setMenuOpen(false)
    setAccountOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!accountOpen) return undefined
    const close = (e) => !accountRef.current?.contains(e.target) && setAccountOpen(false)
    const esc = (e) => e.key === 'Escape' && setAccountOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [accountOpen])

  const handleLogout = async () => {
    setAccountOpen(false)
    setMenuOpen(false)
    try {
      await logout().unwrap()
    } catch {
      // the session is cleared locally either way
    }
    navigate('/login')
  }

  const sections = [
    ['/books', 'Browse', true],
    ['/discover', 'Discover', !staff],
    ['/bookmarks', BRAND.wishlist, customer],
    ['/library', BRAND.library, customer],
    ['/admin', 'Admin', staff],
  ].filter(([, , show]) => show)

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper-card/95 supports-[backdrop-filter]:bg-paper-card/90 supports-[backdrop-filter]:backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:gap-5 sm:px-8 lg:h-[72px]">
        <Link to="/" className="shrink-0" aria-label="BookMarked home">
          <Wordmark />
        </Link>

        <div className="hidden min-w-0 flex-1 justify-center md:flex">
          <SearchBox className="w-full max-w-md" />
        </div>
        <span className="flex-1 md:hidden" />

        <div className="hidden items-center gap-6 lg:flex">
          {sections.map(([to, label]) => <NavLink key={to} to={to} className={navLink}>{label}</NavLink>)}
        </div>

        <div className="flex items-center gap-1 sm:gap-3">
          {!stack.isStaff && (
            <NavLink to="/stack" aria-label={`${BRAND.cart}, ${stack.count} items`}
                     className={({ isActive }) => `relative flex h-11 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium transition-colors hover:text-coral ${isActive ? 'text-coral-deep' : 'text-ink/80'}`}>
              <StackIcon />
              <span className="hidden xl:inline">{BRAND.cart}</span>
              {stack.count > 0 && (
                <span key={stack.count} className="absolute right-0 top-1 flex h-4 min-w-4 animate-bump items-center justify-center rounded-full bg-mustard px-1 text-[10px] font-semibold text-mustard-ink xl:static xl:h-5 xl:min-w-5">
                  {stack.count}
                </span>
              )}
            </NavLink>
          )}

          {user && <NotificationBell />}

          {user ? (
            <div className="relative hidden lg:block" ref={accountRef}>
              <button type="button" onClick={() => setAccountOpen((o) => !o)} aria-haspopup="menu" aria-expanded={accountOpen}
                      className="flex h-11 items-center gap-2 rounded-full pl-1 pr-3 text-sm font-medium text-ink hover:bg-paper-low">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-forest text-xs font-semibold text-paper-card">
                  {user.fullName?.[0]?.toUpperCase() ?? '?'}
                </span>
                {user.fullName.split(' ')[0]}
              </button>
              {accountOpen && (
                <div role="menu" className="absolute right-0 mt-2 origin-top-right animate-menu w-60 overflow-hidden rounded-xl border border-line bg-paper-card py-1 text-sm shadow-lg">
                  <div className="border-b border-line px-4 py-2.5 text-xs text-muted">
                    Signed in as
                    <div className="truncate font-medium text-ink">{user.email}</div>
                  </div>
                  <AccountLinks customer={customer} itemClass="block px-4 py-2.5 hover:bg-paper-low" role="menuitem" />
                  <button role="menuitem" type="button" onClick={handleLogout} disabled={isLoading}
                          className="block w-full px-4 py-2.5 text-left text-coral-deep hover:bg-blush/60">
                    Log out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden items-center gap-2 lg:flex">
              <Link to="/login" className="px-2 py-2 text-sm font-medium text-ink/80 hover:text-coral">Log in</Link>
              <Link to="/signup" className="btn-primary px-5 py-2">Sign up</Link>
            </div>
          )}

          <button type="button" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-controls="site-menu"
                  aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                  className="flex h-11 w-11 items-center justify-center rounded-full border-[1.5px] border-ink lg:hidden">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d={menuOpen ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} />
            </svg>
          </button>
        </div>
      </nav>

      {menuOpen && (
        <div id="site-menu" className="animate-rise border-t border-line bg-paper-card lg:hidden">
          <div className="mx-auto max-w-7xl px-4 pb-6 pt-4 sm:px-8">
            <SearchBox className="md:hidden" />
            <ul className="stagger mt-2">
              {sections.map(([to, label]) => (
                <li key={to}>
                  <NavLink to={to}
                           className={({ isActive }) => `block border-b border-dashed border-line py-3.5 font-serif text-2xl ${isActive ? 'text-coral-deep' : 'text-ink'}`}>
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
            {user ? (
              <div className="mt-5">
                <p className="hand">signed in as {user.fullName.split(' ')[0]}</p>
                <div className="mt-2 grid grid-cols-2 gap-x-4 text-sm">
                  <AccountLinks customer={customer} itemClass="block py-2.5 text-ink/80 hover:text-coral" />
                </div>
                <button type="button" onClick={handleLogout} disabled={isLoading} className="mt-3 py-2 text-sm font-medium text-coral-deep">
                  Log out
                </button>
              </div>
            ) : (
              <div className="mt-6 flex gap-3">
                <Link to="/login" className="btn-secondary flex-1">Log in</Link>
                <Link to="/signup" className="btn-primary flex-1">Sign up</Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

function AccountLinks({ customer, itemClass, role }) {
  const links = [
    ['/account', 'My account', true],
    ['/orders', 'My orders', customer],
    ['/account/addresses', 'Saved addresses', customer],
    ['/notifications', 'Notifications', true],
    ['/account/security', 'Security & sessions', true],
  ].filter(([, , show]) => show)
  return links.map(([to, label]) => <Link key={to} role={role} to={to} className={itemClass}>{label}</Link>)
}
