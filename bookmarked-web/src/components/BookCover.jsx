import { useState } from 'react'

// flat editorial colour blocks: [background, text, ribbon]
const PALETTES = [
  ['#789184', '#F8F7F2', '#FFC928'],
  ['#FFC928', '#251A00', '#1B1C19'],
  ['#BA1B15', '#FFFFFF', '#FFC928'],
  ['#8D087C', '#FFFFFF', '#FFC928'],
  ['#1B1C19', '#F8F7F2', '#F04436'],
  ['#2F4858', '#F8F7F2', '#FFC928'],
  ['#F04436', '#FFFFFF', '#1B1C19'],
  ['#5E6B47', '#F8F7F2', '#FFDAD5'],
]

function hash(text) {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0
  return Math.abs(h)
}

/**
 * The book's cover image, or a generated typographic cover when there is none
 * (or it fails to load): a flat colour block with the title set in Playfair.
 * Colours are stable per title.
 */
export default function BookCover({ title, author, src, className = '', compact = false }) {
  const [failed, setFailed] = useState(false)
  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`Cover of ${title}`}
        loading="lazy"
        onError={() => setFailed(true)}
        className={`aspect-[2/3] w-full bg-paper-low object-cover ${className}`}
      />
    )
  }
  const [bg, fg, ribbon] = PALETTES[hash(title ?? '') % PALETTES.length]
  if (compact) {
    // Thumbnails: colour and ribbon only; text would be unreadable at this size
    return (
      <div role="img" aria-label={`Cover of ${title}`}
           className={`relative aspect-[2/3] w-full overflow-hidden ${className}`} style={{ background: bg }}>
        <span className="absolute right-1 top-0 h-3 w-1.5" style={{ background: ribbon }} />
      </div>
    )
  }
  return (
    <div
      role="img"
      aria-label={`Cover of ${title}`}
      className={`relative flex aspect-[2/3] w-full flex-col justify-between overflow-hidden p-[9%] ${className}`}
      style={{ background: bg, color: fg }}
    >
      <span className="absolute right-[10%] top-0 h-[13%] w-[11%]" style={{ background: ribbon, clipPath: 'polygon(0 0,100% 0,100% 100%,50% 75%,0 100%)' }} />
      <p className="line-clamp-5 break-words pr-[14%] pt-[16%] font-serif text-[15px] font-medium leading-tight [hyphens:auto] sm:text-lg">{title}</p>
      {author && <p className="line-clamp-2 text-[10px] font-medium uppercase tracking-[0.16em] opacity-80">{author}</p>}
    </div>
  )
}
