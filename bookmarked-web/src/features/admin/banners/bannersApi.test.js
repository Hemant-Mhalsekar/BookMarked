import { describe, expect, it } from 'vitest'
import { bannerState, fromLocalInput, toLocalInput, validateBanner } from './bannersApi'

const base = { imageUrl: 'https://cdn.example.com/a.jpg', title: 'Sale', link: '/books', startsAt: '', endsAt: '', displayOrder: '0' }

describe('validateBanner', () => {
  it('accepts a normal banner', () => {
    expect(validateBanner(base)).toEqual({})
    expect(validateBanner({ ...base, link: 'https://example.com/x' })).toEqual({})
    expect(validateBanner({ ...base, link: '' })).toEqual({})
  })
  it('rejects unsafe links and http images', () => {
    expect(validateBanner({ ...base, imageUrl: 'http://cdn.example.com/a.jpg' }).imageUrl).toBeTruthy()
    expect(validateBanner({ ...base, link: 'javascript:alert(1)' }).link).toBeTruthy()
    expect(validateBanner({ ...base, link: '//evil.example.com' }).link).toBeTruthy()
  })
  it('checks the schedule and order', () => {
    expect(validateBanner({ ...base, startsAt: '2026-12-02T10:00', endsAt: '2026-12-01T10:00' }).endsAt).toBeTruthy()
    expect(validateBanner({ ...base, displayOrder: '1.5' }).displayOrder).toBeTruthy()
  })
})

describe('bannerState', () => {
  const now = new Date('2026-12-01T12:00:00Z')
  it('names each state', () => {
    expect(bannerState({ active: false }, now)).toBe('Hidden')
    expect(bannerState({ active: true, startsAt: '2026-12-05T00:00:00Z' }, now)).toBe('Scheduled')
    expect(bannerState({ active: true, endsAt: '2026-11-30T00:00:00Z' }, now)).toBe('Ended')
    expect(bannerState({ active: true }, now)).toBe('Live')
  })
})

describe('local time inputs', () => {
  it('round-trips an instant', () => {
    const iso = '2026-12-01T10:30:00.000Z'
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso)
    expect(fromLocalInput('')).toBeNull()
  })
})
