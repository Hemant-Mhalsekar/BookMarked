/** The reader's yearly goal is a per-device preference for now (no server field yet). */
const KEY = 'bm.readingGoal'

export function readGoal() {
  try {
    const n = Number(localStorage.getItem(KEY))
    return Number.isInteger(n) && n >= 1 && n <= 999 ? n : 12
  } catch {
    return 12
  }
}

export function saveGoal(n) {
  try {
    localStorage.setItem(KEY, String(n))
  } catch {
    // private mode: the goal just won't be remembered
  }
}

/** Books finished in the given year (by finish date, else last update). */
export function finishedIn(items, year) {
  return items.filter((i) => i.status === 'COMPLETED' && new Date(i.finishedAt ?? i.updatedAt).getFullYear() === year)
}
