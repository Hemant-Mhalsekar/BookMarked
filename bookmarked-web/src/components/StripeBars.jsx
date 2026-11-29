/** The stepped mustard / coral / blush / plum bars used as an editorial divider. */
export default function StripeBars({ className = '' }) {
  const bars = [
    ['#FFC928', '64%'],
    ['#F04436', '80%'],
    ['#BA1B15', '86%'],
    ['#FFDAD5', '92%'],
    ['#8D087C', '100%'],
  ]
  return (
    <div className={`flex flex-col items-end ${className}`} aria-hidden="true">
      {bars.map(([color, width]) => (
        <span key={color} className="block h-2.5 sm:h-3" style={{ background: color, width }} />
      ))}
    </div>
  )
}
