import { api } from '../../app/api'

const diagnosticsApi = api.injectEndpoints({
  endpoints: (build) => ({
    connectionCheck: build.query({ query: () => '/admin/diagnostics/connection', keepUnusedDataFor: 0 }),
  }),
})

const { useConnectionCheckQuery } = diagnosticsApi

/**
 * How the server sees this connection. The rate limits and the audit log use "Your address";
 * it should match the address your browser shows on a "what is my IP" site. If it shows a
 * Cloudflare or Render address instead, the client-IP settings need changing (see ClientIpConfig).
 */
export default function ConnectionCheck() {
  const { data, isFetching, error, refetch } = useConnectionCheckQuery()
  return (
    <details className="card">
      <summary className="cursor-pointer text-lg font-semibold">Connection check</summary>
      <p className="mt-2 text-sm text-slate-600">
        The address the server uses for you in rate limits and the audit log. It should be your own public address.
      </p>
      {error && <p className="mt-3 text-sm text-red-600">Couldn’t check the connection.</p>}
      {data && (
        <dl className="mt-3 grid grid-cols-[180px_1fr] gap-y-1.5 text-sm">
          <dt className="text-slate-500">Your address</dt><dd className="font-mono font-semibold">{data.resolvedIp}</dd>
          <dt className="text-slate-500">CF-Connecting-IP</dt><dd className="font-mono">{data.cfConnectingIp ?? '—'}</dd>
          <dt className="text-slate-500">X-Forwarded-For</dt><dd className="break-all font-mono">{data.forwardedFor ?? '—'}</dd>
          <dt className="text-slate-500">Connection from</dt><dd className="font-mono">{data.socketAddress}</dd>
          <dt className="text-slate-500">Settings</dt>
          <dd>Cloudflare header {data.cloudflare ? 'trusted' : 'ignored'} · trusted hops {data.trustedHops}</dd>
        </dl>
      )}
      <button type="button" onClick={refetch} disabled={isFetching} className="btn-secondary mt-4 !min-h-0 py-2 text-sm">
        {isFetching ? 'Checking…' : 'Check again'}
      </button>
    </details>
  )
}
