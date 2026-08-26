import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import * as authService from '../../services/auth.service'
import { env } from '../../lib/config'
import * as v from '../../lib/validators'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)

    const fieldErrors = {
      email: v.email(email) ?? undefined,
      password: v.required(password) ?? undefined,
    }
    setErrors(fieldErrors)
    if (fieldErrors.email || fieldErrors.password) return

    if (env.isPlaceholder) {
      setFormError(
        'Preview configuration detected. Add your real Supabase credentials to .env.local and restart to enable sign-in.',
      )
      return
    }

    setSubmitting(true)
    const { error } = await authService.signIn(email, password)
    setSubmitting(false)

    if (error) {
      setFormError(error)
      return
    }

    const from = (location.state as { from?: string } | null)?.from
    navigate(from && from !== '/login' ? from : '/dashboard', { replace: true })
  }

  return (
    <div>
      <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">Welcome back</h2>
      <p className="mt-1.5 text-sm text-zinc-500">Sign in to manage your business.</p>

      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-4">
        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-rose-500/25 bg-rose-500/[0.07] px-3.5 py-3 text-[13px] leading-snug text-rose-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {formError}
          </div>
        )}

        <Input
          type="email"
          label="Email"
          autoComplete="email"
          placeholder="you@business.com"
          icon={Mail}
          value={email}
          error={errors.email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <div>
          <Input
            type={showPassword ? 'text' : 'password'}
            label="Password"
            autoComplete="current-password"
            placeholder="••••••••"
            icon={Lock}
            value={password}
            error={errors.password}
            onChange={(e) => setPassword(e.target.value)}
            required
            trailing={
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="rounded-md p-1.5 text-zinc-500 transition-colors hover:text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden />
                )}
              </button>
            }
          />
          <div className="mt-2 flex justify-end">
            <Link
              to="/forgot-password"
              className="text-[12.5px] font-medium text-zinc-500 transition-colors hover:text-brand-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
            >
              Forgot password?
            </Link>
          </div>
        </div>

        <Button type="submit" fullWidth size="lg" loading={submitting} loadingText="Signing in…">
          Sign in
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-zinc-500">
        New to LUNA MANAGEMENT?{' '}
        <Link
          to="/signup"
          className="font-medium text-brand-300 transition-colors hover:text-brand-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
        >
          Create an account
        </Link>
      </p>
    </div>
  )
}
