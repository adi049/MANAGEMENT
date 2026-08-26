import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, Building2 } from 'lucide-react'
import { Input, Select, Textarea } from '../../components/ui/Input'
import { Button } from '../../components/ui/Button'
import { Logo } from '../../components/ui/Logo'
import { BUSINESS_TYPES } from '../../lib/constants'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import * as businessService from '../../services/business.service'
import type { BusinessType } from '../../types'
import * as v from '../../lib/validators'

/**
 * One-time onboarding: an authenticated owner with no business yet creates
 * it here via the existing secure RPC (the backend assigns ownership).
 */
export function BusinessSetupPage() {
  const { user, refreshBusiness, signOut } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [type, setType] = useState<BusinessType>('library')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState(user?.email ?? '')
  const [address, setAddress] = useState('')
  const [errors, setErrors] = useState<{ name?: string; phone?: string; email?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)

    const fieldErrors = {
      name: v.required(name) ?? undefined,
      phone: v.optionalPhone(phone) ?? undefined,
      email: v.optionalEmail(email) ?? undefined,
    }
    setErrors(fieldErrors)
    if (fieldErrors.name || fieldErrors.phone || fieldErrors.email) return

    setSubmitting(true)
    const { data, error } = await businessService.createBusiness({
      name: name.trim(),
      type,
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
    })

    if (error || !data) {
      setSubmitting(false)
      setFormError(error ?? 'Unable to create your business right now. Please try again.')
      return
    }

    await refreshBusiness()
    setSubmitting(false)
    toast.success('Business profile created. Welcome aboard!')
    navigate('/dashboard', { replace: true })
  }

  const onSignOut = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-ink-950 px-4 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-0 h-72 w-[36rem] max-w-full -translate-x-1/2 rounded-full bg-brand-500/[0.06] blur-3xl"
      />
      <div className="relative w-full max-w-[520px]">
        <div className="flex items-center justify-between">
          <Logo />
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="text-[13px] font-medium text-zinc-500 transition-colors hover:text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
          >
            Sign out
          </button>
        </div>

        <div className="mt-8 rounded-2xl border border-white/[0.06] bg-ink-900 p-6 shadow-panel sm:p-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-brand-500/25 bg-brand-500/10">
            <Building2 className="h-5 w-5 text-brand-300" aria-hidden />
          </div>
          <h1 className="mt-5 text-xl font-semibold tracking-tight text-zinc-50">
            Set up your business
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">
            This appears across your dashboard, receipts and member communications. You can
            change it later in Settings.
          </p>

          <form onSubmit={onSubmit} noValidate className="mt-7 space-y-4">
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
              label="Business name"
              placeholder="e.g. Central City Library"
              value={name}
              error={errors.name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
            />

            <Select
              label="Business type"
              value={type}
              onChange={(e) => setType(e.target.value as BusinessType)}
              required
            >
              {BUSINESS_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                type="tel"
                label="Phone"
                placeholder="+91 98765 43210"
                value={phone}
                error={errors.phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <Input
                type="email"
                label="Email"
                placeholder="hello@business.com"
                value={email}
                error={errors.email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <Textarea
              label="Address"
              placeholder="Street, area, city, PIN code"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />

            <div className="pt-2">
              <Button
                type="submit"
                fullWidth
                size="lg"
                loading={submitting}
                loadingText="Creating your business…"
              >
                Create business
              </Button>
            </div>
          </form>
        </div>

        <p className="mt-5 text-center text-[12px] text-zinc-600">
          Signed in as <span className="text-zinc-400">{user?.email}</span>
        </p>
      </div>
    </div>
  )
}
