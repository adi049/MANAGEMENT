import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Mail, MailCheck } from 'lucide-react'
import { Input } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import * as authService from '../../services/auth.service'
import { env } from '../../lib/config'
import * as v from '../../lib/validators'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    const err = v.email(email) ?? undefined
    setFieldError(err)
    if (err) return

    if (env.isPlaceholder) {
      setFormError('Preview configuration detected. Connect your Supabase credentials to send reset emails.')
      return
    }

    setSubmitting(true)
    // Note: we show the same confirmation either way — no account enumeration.
    const { error } = await authService.sendPasswordReset(email)
    setSubmitting(false)
    if (error) {
      setFormError(error)
      return
    }
    setSent(true)
  }

  if (sent) {
    return (
      <div className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-brand-500/25 bg-brand-500/10">
          <MailCheck className="h-6 w-6 text-brand-300" aria-hidden />
        </div>
        <h2 className="mt-5 text-2xl font-semibold tracking-tight text-zinc-50">Check your inbox</h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          If an account exists for <span className="font-medium text-zinc-200">{email}</span>, a
          password reset link is on its way.
        </p>
        <Link
          to="/login"
          className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-brand-300 transition-colors hover:text-brand-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back to sign in
        </Link>
      </div>
    )
  }

  return (
    <div>
      <h2 className="text-2xl font-semibold tracking-tight text-zinc-50">Reset your password</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
        Enter the email you signed up with and we'll send you a reset link.
      </p>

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
          error={fieldError}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Button type="submit" fullWidth size="lg" loading={submitting} loadingText="Sending link…">
          Send reset link
        </Button>
      </form>

      <p className="mt-6 text-center">
        <Link
          to="/login"
          className="inline-flex items-center gap-2 text-[13px] font-medium text-zinc-500 transition-colors hover:text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Back to sign in
        </Link>
      </p>
    </div>
  )
}
