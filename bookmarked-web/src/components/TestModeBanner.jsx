import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { selectUser } from '../features/auth/authSlice'
import { TEST_MODE } from '../testMode'

const KEY = 'bm.testModeHidden'

function hiddenAlready() {
  try {
    return sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/** A slim strip above the navbar: no real money moves, how to pay, and the demo logins. */
export default function TestModeBanner() {
  const user = useSelector(selectUser)
  const [hidden, setHidden] = useState(hiddenAlready)
  if (!TEST_MODE || hidden) return null

  const hide = () => {
    setHidden(true)
    try {
      sessionStorage.setItem(KEY, '1')
    } catch {
      // private mode: it just comes back next visit
    }
  }

  return (
    <div role="note" aria-label="Test mode" className="bg-forest text-paper-card">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-2 text-[13px] sm:px-8">
        <span className="shrink-0 rounded-full bg-mustard px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-mustard-ink">Test mode</span>
        {/* phones: one short line */}
        <p className="min-w-0 flex-1 leading-snug sm:hidden">
          No real money moves.{' '}
          <a href="https://razorpay.com/docs/payments/payments/test-card-details/" target="_blank" rel="noopener noreferrer"
             className="font-semibold underline underline-offset-2">Test cards<span className="sr-only"> (opens a new tab)</span></a>
          {!user && <> · <Link to="/login" className="font-semibold underline underline-offset-2">Demo logins</Link></>}
        </p>
        <p className="hidden min-w-0 flex-1 leading-snug sm:block">
          A portfolio shop: no real money moves. Pay with a{' '}
          <a href="https://razorpay.com/docs/payments/payments/test-card-details/" target="_blank" rel="noopener noreferrer"
             className="font-semibold underline underline-offset-2">Razorpay test card<span className="sr-only"> (opens a new tab)</span></a>
          {' '}or the UPI ID <code className="rounded bg-white/10 px-1 font-mono">success@razorpay</code>, or choose Cash on Delivery.
          {!user && (
            <>
              {' '}
              <Link to="/login" className="font-semibold underline underline-offset-2">Try the demo logins</Link>
            </>
          )}
        </p>
        <button type="button" onClick={hide} aria-label="Hide the test mode note"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-white/10">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
    </div>
  )
}
