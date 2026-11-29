import { describe, expect, it } from 'vitest'
import { parseApiError } from './errors'

describe('parseApiError', () => {
  it('keeps the API message and field errors', () => {
    const e = parseApiError({ status: 400, data: { error: 'VALIDATION_FAILED', message: 'Some fields are invalid.', fieldErrors: { email: 'Bad' } } })
    expect(e).toMatchObject({ code: 'VALIDATION_FAILED', message: 'Some fields are invalid.', fieldErrors: { email: 'Bad' } })
  })
  it('quotes the request id on server errors', () => {
    const e = parseApiError({ status: 500, data: { error: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.', requestId: 'abc123def4567890' } })
    expect(e.message).toBe('Something went wrong. Please try again. (Reference: abc123def4567890)')
    expect(e.requestId).toBe('abc123def4567890')
  })
  it('explains a gateway error page with no JSON body', () => {
    const e = parseApiError({ status: 'PARSING_ERROR', originalStatus: 502, data: '<html>502</html>' })
    expect(e.code).toBe('SERVER_ERROR')
    expect(e.message).toMatch(/trouble right now/)
  })
  it('handles network failures and rate limits', () => {
    expect(parseApiError({ status: 'FETCH_ERROR' }).code).toBe('NETWORK')
    expect(parseApiError({ status: 429, data: {} }).code).toBe('RATE_LIMITED')
  })
})
