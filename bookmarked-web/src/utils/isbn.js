/** ISBN helpers matching the backend: checksum-validated, always handed on as ISBN-13. */

const clean = (raw) => String(raw ?? '').replace(/[\s-]/g, '').toUpperCase()

function valid13(isbn) {
  if (!/^\d{13}$/.test(isbn)) return false
  let sum = 0
  for (let i = 0; i < 12; i++) sum += Number(isbn[i]) * (i % 2 === 0 ? 1 : 3)
  return (10 - (sum % 10)) % 10 === Number(isbn[12])
}

function valid10(isbn) {
  if (!/^\d{9}[\dX]$/.test(isbn)) return false
  let sum = 0
  for (let i = 0; i < 10; i++) sum += (isbn[i] === 'X' ? 10 : Number(isbn[i])) * (10 - i)
  return sum % 11 === 0
}

/** "0-306-40615-2" → "9780306406157"; anything invalid → null. */
export function toIsbn13(raw) {
  const isbn = clean(raw)
  if (valid13(isbn)) return isbn
  if (!valid10(isbn)) return null
  const body = `978${isbn.slice(0, 9)}`
  let sum = 0
  for (let i = 0; i < 12; i++) sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3)
  return body + ((10 - (sum % 10)) % 10)
}

/** Barcodes on books are EAN-13 starting 978/979; anything else (prices, other products) isn't an ISBN. */
export function isbnFromBarcode(raw) {
  const code = clean(raw)
  return /^97[89]\d{10}$/.test(code) && valid13(code) ? code : null
}

/** Does the text look like an ISBN attempt (mostly digits), so a search should use the ISBN field? */
export function looksLikeIsbn(raw) {
  const s = String(raw ?? '').trim()
  if (!/^[\d\s-]+[\dXx]$/.test(s)) return false
  const digits = s.replace(/[\s-]/g, '')
  return digits.length === 10 || digits.length === 13
}
