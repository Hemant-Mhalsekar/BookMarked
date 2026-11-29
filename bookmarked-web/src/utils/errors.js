/**
 * Normalises an RTK Query error into { code, message, fieldErrors }.
 * The backend always answers with { status, error, message, fieldErrors, requestId }.
 */
export function parseApiError(err) {
  if (!err) return null
  if (err.status === 'FETCH_ERROR') {
    return { code: 'NETWORK', message: 'Cannot reach the server. Check your connection and try again.', fieldErrors: {} }
  }
  const data = err.data ?? {}
  if (err.status === 429 || data.error === 'RATE_LIMITED') {
    return { code: 'RATE_LIMITED', message: 'Too many attempts. Please wait a minute and try again.', fieldErrors: {} }
  }
  // 5xx (or a proxy's HTML error page while the API is waking up): say so, and quote
  // the request id the API logged, so the problem can be found in the server logs
  // a non-JSON body arrives as PARSING_ERROR with the real HTTP status in originalStatus
  const httpStatus = err.status === 'PARSING_ERROR' ? err.originalStatus : err.status
  const serverSide = typeof httpStatus === 'number' && httpStatus >= 500
  let message = data.message ?? (serverSide
    ? 'The server is having trouble right now. Please try again in a minute.'
    : 'Something went wrong. Please try again.')
  if (serverSide && data.requestId) message += ` (Reference: ${data.requestId})`
  return {
    code: data.error ?? (serverSide ? 'SERVER_ERROR' : 'UNKNOWN'),
    message,
    fieldErrors: data.fieldErrors ?? {},
    requestId: data.requestId ?? null,
  }
}
