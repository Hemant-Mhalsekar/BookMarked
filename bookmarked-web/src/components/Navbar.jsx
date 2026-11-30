import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { selectUser } from '../features/auth/authSlice'
import { useLogoutMutation } from '../features/auth/authApi'
import { BRAND } from '../brand'
import { useStack } from '../features/stack/useStack'
import NotificationBell from '../features/notifications/NotificationBell'
import { Wordmark } from './Logo'
import SearchBox from './SearchBox'

const navLink = ({ isActive }) =>
  `px-2 py-1 text-[13px] font-medium transition-colors ${isActive
    ? 'border-b border-ink text-ink'
    : 'border-b border-transparent text-ink/70 hover:text-ink'}`

export default function Navbar() {
  const user = useSelector(selectUser)
  const [logout, { isLoading }] = useLogoutMutation()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const stack = useStack()

  const handleLogout = async () => {
    setOpen(false)
    try {
      await logout().unwrap()
    } catch {
      // the session is cleared locally either way
    }
    navigate('/login')
  }

  const customer = !!user && user.accountType !== 'STAFF'

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/95 supports-[backdrop-filter]:bg-paper/90">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:gap-4 sm:px-8">
        <Link to="/" className="shrink-0" aria-label="BookMarked home">
          <Wordmark />
        </Link>

        <SearchBox className="hidden max-w-md flex-1 md:block" />

        <div className="flex items-center gap-2 sm:gap-4">
          <NavLink to="/books" className={(a) => `${navLink(a)} hidden sm:inline-block`}>
            Browse
          </NavLink>
          <NavLink to="/discover" className={(a) => `${navLink(a)} hidden sm:inline-block`}>
            Discover
          </NavLink>
          {customer && (
            <>
              <NavLink to="/bookmarks" className={(a) => `${navLink(a)} hidden sm:inline-block`}>
                {BRAND.wishlist}
              </NavLink>
              <NavLink to="/library" className={(a) => `${navLink(a)} hidden lg:inline-block`}>
                {BRAND.library}
              </NavLink>
            </>
          )}
          {!stack.isStaff && (
            <NavLink to="/stack" className={navLink} aria-label={`${BRAND.cart}, ${stack.count} items`}>
              <span className="relative inline-flex items-center gap-1.5">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M4 7h16M5 12h14M6 17h12" strokeLinecap="round" />
                </svg>
                <span className="hidden lg:inline">{BRAND.cart}</span>
                {stack.count > 0 && (
                  <span className="absolute -right-2.5 -top-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-mustard px-1 text-[10px] font-semibold text-mustard-ink lg:static lg:ml-0.5">
                    {stack.count}
                  </span>
                )}
              </span>
            </NavLink>
          )}
          {user?.accountType === 'STAFF' && (
            <NavLink to="/admin" className={navLink}>
              Admin
            </NavLink>
          )}

          {user && <NotificationBell />}

          {user ? (
            <div className="relative ml-1">
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                className="flex items-center gap-2 py-1 pl-1 pr-1 text-[13px] font-medium text-ink sm:pr-2 hover:text-ink/70"
                aria-haspopup="menu"
                aria-expanded={open}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-xs font-semibold text-paper">
                  {user.fullName?.[0]?.toUpperCase() ?? '?'}
                </span>
                <span className="hidden sm:inline">{user.fullName.split(' ')[0]}</span>
              </button>
              {open && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 overflow-hidden border border-line bg-white py-1 text-sm shadow-lg"
                  onMouseLeave={() => setOpen(false)}
                >
                  <div className="border-b border-slate-100 px-4 py-2 text-xs text-slate-500">
                    Signed in as
                    <div className="truncate font-medium text-slate-800">{user.email}</div>
                  </div>
                  <Link role="menuitem" to="/account" className="block px-4 py-2 hover:bg-slate-50" onClick={() => setOpen(false)}>
                    My account
                  </Link>
                  {user.accountType !== 'STAFF' && (
                    <>
                      <Link role="menuitem" to="/books" className="block px-4 py-2 hover:bg-slate-50 sm:hidden" onClick={() => setOpen(false)}>
                        Browse
                      </Link>
                      <Link role="menuitem" to="/bookmarks" className="block px-4 py-2 hover:bg-slate-50 sm:hidden" onClick={() => setOpen(false)}>
                        {BRAND.wishlist}
                      </Link>
                      <Link role="menuitem" to="/library" className="block px-4 py-2 hover:bg-slate-50" onClick={() => setOpen(false)}>
                        {BRAND.library}
                      </Link>
                      <Link role="menuitem" to="/orders" className="block px-4 py-2 hover:bg-slate-50" onClick={() => setOpen(false)}>
                        My orders
                      </Link>
                      <Link role="menuitem" to="/account/addresses" className="block px-4 py-2 hover:bg-slate-50" onClick={() => setOpen(false)}>
                        Saved addresses
                      </Link>
                    </>
                  )}
                  <Link role="menuitem" to="/notifications" className="block px-4 py-2 hover:bg-slate-50" onClick={() => setOpen(false)}>
                    Notifications
                  </Link>
                  <Link
                    role="menuitem"
                    to="/account/security"
                    className="block px-4 py-2 hover:bg-slate-50"
                    onClick={() => setOpen(false)}
                  >
                    Security & sessions
                  </Link>
                  <button
                    role="menuitem"
                    type="button"
                    onClick={handleLogout}
                    disabled={isLoading}
                    className="block w-full px-4 py-2 text-left text-red-700 hover:bg-red-50"
                  >
                    Log out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1 sm:ml-2 sm:gap-2">
              <Link to="/login" className="whitespace-nowrap px-1.5 py-2 text-[13px] font-medium text-ink/80 hover:text-ink sm:px-2">
                Log in
              </Link>
              <Link to="/signup" className="btn-primary whitespace-nowrap px-3 py-2 text-[13px] sm:px-4">
                Sign up
              </Link>
            </div>
          )}
        </div>
      </nav>
      {/* phones: the main sections as a scrollable strip under the bar */}
      <nav aria-label="Sections" className="no-scrollbar flex gap-5 overflow-x-auto border-t border-line px-4 sm:hidden">
        {[
          ['/books', 'Browse', true],
          ['/discover', 'Discover', true],
          ['/bookmarks', BRAND.wishlist, customer],
          ['/library', BRAND.library, customer],
        ].filter(([, , show]) => show).map(([to, label]) => (
          <NavLink key={to} to={to}
                   className={({ isActive }) => `whitespace-nowrap border-b-2 py-2.5 text-[13px] font-medium ${isActive ? 'border-ink text-ink' : 'border-transparent text-muted'}`}>
            {label}
          </NavLink>
        ))}
      </nav>
    </header>
  )
}
