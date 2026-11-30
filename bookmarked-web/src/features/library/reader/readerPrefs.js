import { useCallback, useState } from 'react'

/** How the reader looks and feels, remembered on this device. */
const KEY = 'bm.readerPrefs'

export const SURFACES = [
  { id: 'paper', label: 'Paper', bg: '#F5EEE1', fg: '#2A2119' },
  { id: 'white', label: 'White', bg: '#FFFFFF', fg: '#1F1A15' },
  { id: 'sepia', label: 'Sepia', bg: '#F1E2CC', fg: '#3D2314' },
  { id: 'dusk', label: 'Dusk', bg: '#2C2B36', fg: '#F5EEE1' },
  { id: 'night', label: 'Night', bg: '#141312', fg: '#EFE9DF' },
]

export const TEXTURES = [
  { id: 'none', label: 'Clean' },
  { id: 'grain', label: 'Fine grain' },
  { id: 'vintage', label: 'Vintage' },
  { id: 'linen', label: 'Linen' },
  { id: 'laid', label: 'Laid paper' },
]

export const DEFAULT_PREFS = {
  surface: 'paper',
  texture: 'grain',
  textureStrength: 55,
  singlePage: false,
  zoomed: false,
  sound: true,
  curl: true,
}

export function readPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const prefs = { ...DEFAULT_PREFS, ...(saved && typeof saved === 'object' ? saved : {}) }
    if (!SURFACES.some((s) => s.id === prefs.surface)) prefs.surface = DEFAULT_PREFS.surface
    if (!TEXTURES.some((t) => t.id === prefs.texture)) prefs.texture = DEFAULT_PREFS.texture
    prefs.textureStrength = Math.min(100, Math.max(10, Number(prefs.textureStrength) || DEFAULT_PREFS.textureStrength))
    return prefs
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

export function useReaderPrefs() {
  const [prefs, setPrefs] = useState(readPrefs)
  const update = useCallback((patch) => {
    setPrefs((current) => {
      const next = { ...current, ...patch }
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        // private mode: the choice just isn't remembered
      }
      return next
    })
  }, [])
  return [prefs, update]
}

export const isDarkSurface = (id) => id === 'dusk' || id === 'night'
