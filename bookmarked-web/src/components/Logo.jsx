/**
 * The BookMarked mark, inlined so it never depends on a separate request
 * (an <img> of /favicon.svg can be broken by caches or proxies). Same drawing as public/favicon.svg.
 */
export default function Logo({ className = 'h-7 w-7' }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <rect width="32" height="32" fill="#2A2119" />
      <path d="M10 6h12v21l-6-4.4-6 4.4z" fill="#FBF7EF" />
      <path d="M13 6h6v9l-3-2.2-3 2.2z" fill="#E3A92B" />
    </svg>
  )
}

/** "BookMarked." set in Playfair, with the mark beside it. */
export function Wordmark({ className = '' }) {
  return (
    <span className={`flex items-center gap-2 ${className}`}>
      <Logo className="h-7 w-7 shrink-0 rounded-sm" />
      <span className="font-serif text-xl font-semibold tracking-tight text-ink sm:text-2xl">BookMarked.</span>
    </span>
  )
}
