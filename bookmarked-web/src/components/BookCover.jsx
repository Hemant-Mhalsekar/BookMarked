import { useState } from 'react'
import { coverColours } from '../utils/coverColours'

/**
 * The book's cover image, or a generated cover when there is none (or it fails to load):
 * a printed colour block with the title set in Playfair. Shaped like a real book, with a
 * shaded spine edge.
 */
export default function BookCover({ title, author, src, className = '', compact = false }) {
  const [failed, setFailed] = useState(false)
  const shape = 'aspect-[2/3] w-full rounded-[3px_6px_6px_3px] shadow-cover'
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`Cover of ${title}`}
        loading="lazy"
        onError={() => setFailed(true)}
        className={`${shape} bg-paper-low object-cover ${className}`}
      />
    )
  }
  const { bg, fg, ribbon, pattern } = coverColours(title)
  if (compact) {
    // Thumbnails: colour and ribbon only; text would be unreadable at this size
    return (
      <div role="img" aria-label={`Cover of ${title}`}
           className={`relative overflow-hidden ${shape} ${className}`} style={{ background: `${pattern}, ${bg}` }}>
        <span className="absolute right-1.5 top-0 h-3 w-1.5" style={{ background: ribbon }} />
      </div>
    )
  }
  return (
    <div
      role="img"
      aria-label={`Cover of ${title}`}
      className={`relative flex flex-col justify-between overflow-hidden p-[10%] pl-[13%] ${shape} ${className}`}
      style={{ background: `${pattern}, ${bg}`, color: fg }}
    >
      <span className="absolute right-[10%] top-0 h-[13%] w-[11%]" style={{ background: ribbon, clipPath: 'polygon(0 0,100% 0,100% 100%,50% 75%,0 100%)' }} />
      <p className="line-clamp-5 break-words pr-[14%] pt-[16%] font-serif text-[15px] font-medium leading-tight [hyphens:auto] sm:text-lg">{title}</p>
      {author && <p className="line-clamp-2 text-[10px] font-semibold uppercase tracking-[0.16em] opacity-85">{author}</p>}
    </div>
  )
}
