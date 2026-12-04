import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthCard from '../../components/AuthCard'
import { Alert, PasswordInput, SubmitButton, TextInput } from '../../components/ui'
import { DEMO_LOGINS, TEST_MODE } from '../../testMode'
import { parseApiError } from '../../utils/errors'
import { useLoginMutation } from './authApi'

export default function LoginPage() {
  const [form, setForm] = useState({ identifier: '', password: '' })
  const [login, { isLoading, error }] = useLoginMutation()
  const [demo, setDemo] = useState(null)
  const navigate = useNavigate()
  const location = useLocation()
  const apiError = parseApiError(error)

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }))

  const signIn = async (identifier, password) => {
    try {
      const data = await login({ identifier, password }).unwrap()
      const fallback = data.user.accountType === 'STAFF' ? '/admin' : '/'
      navigate(location.state?.from ? `${location.state.from.pathname}${location.state.from.search ?? ''}` : fallback, { replace: true })
    } catch {
      // shown below
    } finally {
      setDemo(null)
    }
  }

  const onSubmit = (e) => {
    e.preventDefault()
    signIn(form.identifier.trim(), form.password)
  }

  const tryDemo = (d) => {
    setDemo(d.key)
    signIn(d.identifier, d.password)
  }

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in with your email or mobile number."
      footer={
        <>
          New to BookMarked? <Link to="/signup" className="link">Create an account</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {apiError && (
          <Alert type={apiError.code === 'ACCOUNT_LOCKED' ? 'warning' : 'error'}>
            {apiError.message}
            {apiError.code === 'ACCOUNT_LOCKED' && (
              <>
                {' '}
                <Link to="/forgot-password" className="link">Reset password</Link>
              </>
            )}
          </Alert>
        )}
        <TextInput
          label="Email or mobile number"
          name="identifier"
          autoComplete="username"
          value={form.identifier}
          onChange={onChange}
          placeholder="you@example.com or 98765 43210"
          required
        />
        <div className="space-y-1">
          <PasswordInput
            name="password"
            autoComplete="current-password"
            value={form.password}
            onChange={onChange}
            required
          />
          <div className="text-right">
            <Link to="/forgot-password" className="link text-xs">Forgot password?</Link>
          </div>
        </div>
        <SubmitButton loading={isLoading && !demo} disabled={!form.identifier || !form.password || isLoading}>
          Log in
        </SubmitButton>
      </form>
      {TEST_MODE && (
        <div className="mt-6 border-t border-dashed border-line pt-5">
          <p className="hand text-center">just looking?</p>
          <p className="text-center text-sm font-semibold">Try the demo, no sign-up needed</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {DEMO_LOGINS.map((d) => (
              <button key={d.key} type="button" onClick={() => tryDemo(d)} disabled={isLoading}
                      className="rounded-xl border-[1.5px] border-line bg-paper px-3 py-2.5 text-left transition-colors hover:border-forest disabled:opacity-60">
                <span className="block text-sm font-semibold">{demo === d.key ? 'Signing in…' : d.label}</span>
                <span className="block text-xs text-muted">{d.sub}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-[11px] text-muted">Shared accounts: anyone can use them, nobody can change them.</p>
        </div>
      )}
    </AuthCard>
  )
}
