import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, UserRoundX } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card, EmptyState } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { PhotoPicker, type PhotoSelection } from '../../components/members/PhotoPicker'
import { ProfileSkeleton } from '../../components/ui/Skeleton'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import * as membersService from '../../services/members.service'
import { removeMemberPhoto, uploadMemberPhoto } from '../../services/photos.service'
import * as v from '../../lib/validators'

/**
 * Edit Member — personal details + photo only.
 * Memberships and payments are deliberately NOT touched here; they live in
 * the renewal/payment flows so historical records stay intact.
 */
export function MemberEditPage() {
  const { id } = useParams<{ id: string }>()
  const { business } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [originalPhotoPath, setOriginalPhotoPath] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [governmentId, setGovernmentId] = useState('')
  const [photo, setPhoto] = useState<PhotoSelection>({ photo: null, removed: false })

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!id) return
    let alive = true
    // Lean read: only the editable fields — never pulls membership/payment
    // history just to prefill this form.
    void membersService.getMemberForEdit(id).then((result) => {
      if (!alive) return
      if (result.error || !result.data) {
        setLoadError(result.error ?? 'Unable to load this member.')
      } else {
        const m = result.data
        setName(m.name)
        setPhone(m.phone)
        setAddress(m.address ?? '')
        setGovernmentId(m.government_id ?? '')
        setOriginalPhotoPath(m.photo_url || null)
      }
      setLoading(false)
    })
    return () => {
      alive = false
    }
  }, [id])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!id || !business || saving) return

    const nextErrors: Record<string, string> = {}
    if (v.required(name)) nextErrors.name = 'Full name is required.'
    const phoneErr = v.phone(phone)
    if (phoneErr) nextErrors.phone = phoneErr
    if (governmentId.trim().length > 0 && governmentId.trim().length < 4) {
      nextErrors.governmentId = 'Enter a valid ID number.'
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSaving(true)

    // Photo handling — upload/replace/remove produce the path we persist.
    let photoPathToSave: string | undefined
    let newUploadedPath: string | null = null

    if (photo.photo) {
      const uploaded = await uploadMemberPhoto(business.id, id, photo.photo)
      if (uploaded.error || !uploaded.path) {
        setSaving(false)
        toast.error('Photo upload failed. Your other changes were not saved — please try again.')
        return
      }
      photoPathToSave = uploaded.path
      newUploadedPath = uploaded.path
    } else if (photo.removed) {
      // Backend uses COALESCE(p_photo_url, photo_url): NULL means "keep".
      // '' is the "cleared" sentinel the UI treats as no photo.
      photoPathToSave = ''
    }

    const updateError = await membersService.updateMember({
      memberId: id,
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim() || null,
      governmentId: governmentId.trim() || null,
      photoPath: photoPathToSave,
    })

    if (updateError) {
      setSaving(false)
      // Clean up an orphaned upload if attaching it failed.
      if (newUploadedPath) void removeMemberPhoto(newUploadedPath)
      toast.error(updateError)
      return
    }

    // Best-effort cleanup of the replaced/removed storage object.
    if ((newUploadedPath || photo.removed) && originalPhotoPath && originalPhotoPath !== newUploadedPath) {
      void removeMemberPhoto(originalPhotoPath)
    }

    setSaving(false)
    toast.success('Member updated.')
    navigate(`/members/${id}`)
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl">
        <ProfileSkeleton />
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-2xl">
        <Card>
          <EmptyState
            icon={UserRoundX}
            title="Member unavailable"
            description={loadError}
            action={
              <Link to="/members">
                <Button variant="secondary" size="sm">
                  Back to members
                </Button>
              </Link>
            }
          />
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        to={`/members/${id}`}
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-zinc-500 transition-colors hover:text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 rounded"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to profile
      </Link>

      <h2 className="mt-4 text-xl font-semibold tracking-tight text-zinc-50">Edit Member</h2>
      <p className="mt-1 text-sm leading-relaxed text-zinc-500">
        Personal details only — memberships and payments are managed from the profile so history
        stays intact.
      </p>

      <form onSubmit={onSubmit} noValidate>
        <Card className="mt-6 p-5 sm:p-6">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Full name"
                value={name}
                error={errors.name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                required
              />
              <Input
                type="tel"
                label="Phone number"
                value={phone}
                error={errors.phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
                required
              />
            </div>
            <Input
              label="Address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              autoComplete="street-address"
            />
            <Input
              label="Government ID / Aadhaar number"
              value={governmentId}
              error={errors.governmentId}
              onChange={(e) => setGovernmentId(e.target.value)}
              hint="Optional — stored securely and masked in lists."
              autoComplete="off"
            />
            <PhotoPicker
              memberName={name || 'Member'}
              existingPath={originalPhotoPath}
              value={photo}
              onChange={setPhoto}
              disabled={saving}
            />
          </div>
        </Card>

        <div className="mt-6 flex items-center justify-end gap-3 pb-2">
          <Button variant="secondary" onClick={() => navigate(`/members/${id}`)} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} loadingText="Saving changes…">
            Save changes
          </Button>
        </div>
      </form>
    </div>
  )
}
