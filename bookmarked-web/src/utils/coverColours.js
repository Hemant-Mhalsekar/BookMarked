// cosy colour blocks: [background, text, ribbon]
const PALETTES = [
  ['#2F4A3A', '#FBF7EF', '#E3A92B'],
  ['#E3A92B', '#2A2119', '#2A2119'],
  ['#C2562F', '#FBF7EF', '#E3A92B'],
  ['#6B2D4F', '#FBF7EF', '#E3A92B'],
  ['#1F2A36', '#F5EEE1', '#C2562F'],
  ['#8FA58C', '#1F2A1F', '#C2562F'],
  ['#EADBC3', '#2A2119', '#2F4A3A'],
  ['#8A5A35', '#FBF7EF', '#E3A92B'],
]

// a quiet printed pattern on each generated cover, so a shelf of them doesn't look flat
const PATTERNS = [
  'repeating-linear-gradient(135deg, rgba(0,0,0,.06) 0 8px, transparent 8px 16px)',
  'radial-gradient(circle at 78% 72%, rgba(255,255,255,.22) 0 26%, transparent 27%)',
  'linear-gradient(transparent 70%, rgba(255,255,255,.18) 70% 73%, transparent 73%)',
  'repeating-linear-gradient(0deg, rgba(255,255,255,.07) 0 2px, transparent 2px 12px)',
  'linear-gradient(90deg, transparent 50%, rgba(0,0,0,.06) 50%)',
  'radial-gradient(circle at 25% 80%, rgba(0,0,0,.1) 0 18%, transparent 19%)',
]

function hash(text) {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** Stable colours for a title: the same book always gets the same generated cover and spine. */
export function coverColours(title) {
  const h = hash(title ?? '')
  const [bg, fg, ribbon] = PALETTES[h % PALETTES.length]
  return { bg, fg, ribbon, pattern: PATTERNS[(h >> 3) % PATTERNS.length], light: bg === '#EADBC3' || bg === '#E3A92B' }
}
