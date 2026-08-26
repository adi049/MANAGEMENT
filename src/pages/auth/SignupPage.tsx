import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, Lock, Mail, MailCheck } from 'lucide-react'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import * as authService from '../../services/auth.service'
import { env } from '../../lib/config'
import * as v from '../../lib/validators'

export function SignupPage() {
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string; confirm?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)

    const fieldErrors = {
      email: v.email(email) ?? undefined,
      password: v.minLength(8)(password) ?? undefined,
      confirm: confirm === password ? undefined : 'Passwords do not match.',
    }
    setErrors(fieldErrors)
    if (fieldErrors.email || fieldErrors.password || fieldErrors.confirm) return

    if (env.isPlaceholder) {
      setFormError(
        'Preview configuration detected. Add your real Supabase credentials to .env.local and restart to create an account.',
      )
      return
    }

    setSubmitting(true)
    const { error, needsEmailConfirmation } = await authService.signUp(email, password)
    setSubmitting(false)

    if (error) {
      setFormError(error)
      return
    }
    if (needsEmailConfirmation) {
      setAwaitingConfirmation(true)
      return
    }
    // Email confirmation disabled in project → session already exists; guards redirect.
    navigate('/dashboard', { replace: true })
  }

  if (awaitingConfirmation) {
    return (
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-brand-500/25 bg-brand-500/10">
          <MailCheck className="h-6 w-6 text-brand-300" aria-hidden />
        </div>
        <h2 className="mt-5 text-2xl font-semibold tracking-tight text-zinc-50">
          Confirm your email
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          We sent a confirmation link to{' '}
          <span className="font-medium text-zinc-200">{email}</span>. Confirm your address, then
          sign in to set up your business.
        </p>
        <Button className="mt-8" fullWidth size="lg" onClick={() => navigate('/login')}>
          Back to sign in
        </Button>
      </div>
    )
  }

  return (
    <div>
      <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">Create your account</h2>
      <p className="mt-1.5 text-sm text-zinc-500">Set up your workspace in under two minutes.</p>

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

        <Input
          type={showPassword ? 'text' : 'password'}
          label="Password"
          autoComplete="new-password"
          placeholder="Minimum 8 characters"
          icon={Lock}
          value={password}
          error={errors.password}
          hint={errors.password ? undefined : 'At least 8 characters.'}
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
              {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
            </button>
          }
        />

        <Input
          type={showPassword ? 'text' : 'password'}
          label="Confirm password"
          autoComplete="new-password"
          placeholder="Repeat your password"
          icon={Lock}
          value={confirm}
          error={errors.confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
        />

        <Button
          type="submit"
          fullWidth
          size="lg"
          loading={submitting}
          loadingText="Creating account…"
        >
          Create account
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-zinc-500">
        Already have an account?{' '}
        <Link
          to="/login"
          className="font-medium text-brand-300 transition-colors hover:text-brand-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
        >
          Sign in
        </Link>
      </p>
    </div>
  )
}
