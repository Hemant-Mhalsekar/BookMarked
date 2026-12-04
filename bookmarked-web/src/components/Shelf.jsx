/**
 * Books standing on a wooden plank. Scrolls sideways (with snap) when the row is wider
 * than the screen, so phones get a swipeable shelf.
 */
export default function Shelf({ children, className = '', itemsClassName = 'gap-5 sm:gap-7', label, align = 'end' }) {
  return (
    <div className={className}>
      <div role={label ? 'list' : undefined} aria-label={label}
           className={`stagger no-scrollbar flex snap-x snap-mandatory overflow-x-auto px-1 pt-6 ${align === 'start' ? 'items-start pb-2' : 'items-end'} ${itemsClassName}`}>
        {children}
      </div>
      <div className="plank" aria-hidden="true" />
    </div>
  )
}
