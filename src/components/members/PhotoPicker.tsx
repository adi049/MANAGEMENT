import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Camera, ImageUp, Trash2, UserRound } from 'lucide-react'
import { Button } from '../ui/Button'
import {
  describePhotoFile,
  preparePhoto,
  type PreparedPhoto,
} from '../../services/photos.service'
import { MemberAvatar } from './MemberAvatar'
import { CameraCaptureModal, supportsGetUserMedia } from './CameraCaptureModal'

export interface PhotoSelection {
  /** Compressed photo ready to upload, or null when nothing new was chosen. */
  photo: PreparedPhoto | null
  /** True when the user explicitly removed an existing photo. */
  removed: boolean
}

/**
 * Member photo picker — upload from files, camera capture on supported
 * devices (capture attribute), preview, replace, remove.
 *
 * The binary never touches Postgres: on save the parent uploads the prepared
 * blob to the private member-photos bucket and stores the object PATH.
 */
export function PhotoPicker({
  memberName,
  existingPath,
  value,
  onChange,
  disabled = false,
}: {
  memberName: string
  /** Current storage path when editing (''/null = none). */
  existingPath?: string | null
  value: PhotoSelection
  onChange: (selection: PhotoSelection) => void
  disabled?: boolean
}) {
  const uploadInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const [showExisting, setShowExisting] = useState(Boolean(existingPath))

  // If an existing photo re-appears (e.g. profile refetch), reset the picker.
  useEffect(() => {
    setShowExisting(Boolean(existingPath))
  }, [existingPath])

  const [camOpen, setCamOpen] = useState(false)

  /** Shared pipeline for every source (upload, camera picker, camera modal):
   *  validate → preparePhoto() compress/resize → parent state. */
  const accept = async (file: File) => {
    const preError = describePhotoFile(file)
    if (preError) {
      setError(preError)
      return
    }

    setError(null)
    setProcessing(true)
    try {
      const photo = await preparePhoto(file)
      onChange({ photo, removed: false })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process this image.')
    } finally {
      setProcessing(false)
    }
  }

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = '' // allow re-picking the same file
    if (!file) return
    void accept(file)
  }

  /** Desktop-capable devices get the live camera modal; others keep the
   *  native capture-attribute picker (prefers the rear camera on mobile). */
  const openCamera = () => {
    if (supportsGetUserMedia()) setCamOpen(true)
    else cameraInputRef.current?.click()
  }

  const handleCaptured = (file: File) => {
    setCamOpen(false)
    void accept(file) // same existing preparePhoto() pipeline as uploads
  }

  const handleFallbackPicker = () => {
    setCamOpen(false)
    cameraInputRef.current?.click()
  }

  const remove = () => {
    if (value.photo) URL.revokeObjectURL(value.photo.previewUrl)
    setShowExisting(false)
    setError(null)
    onChange({ photo: null, removed: Boolean(existingPath) })
  }

  const hasPreview = Boolean(value.photo) || (showExisting && Boolean(existingPath))

  return (
    <div className="w-full">
      <span className="mb-1.5 block text-[13px] font-medium text-zinc-400">Photo</span>

      <div className="flex items-start gap-4">
        {/* Preview */}
        {value.photo ? (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-800">
            <img src={value.photo.previewUrl} alt="New member photo preview" className="h-full w-full object-cover" />
          </div>
        ) : showExisting && existingPath ? (
          <MemberAvatar path={existingPath} name={memberName} size="xl" />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-dashed border-white/[0.12] bg-ink-850 text-zinc-600">
            <UserRound className="h-7 w-7" aria-hidden />
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={disabled || processing}
              onClick={() => uploadInputRef.current?.click()}
            >
              <ImageUp className="h-4 w-4" aria-hidden />
              {hasPreview ? 'Replace' : 'Upload'} photo
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || processing}
              onClick={openCamera}
            >
              <Camera className="h-4 w-4" aria-hidden />
              Use camera
            </Button>
            {hasPreview && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled || processing}
                onClick={remove}
                className="text-rose-300/90 hover:bg-rose-500/[0.08] hover:text-rose-300"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
                Remove
              </Button>
            )}
          </div>
          <p className="text-[11.5px] leading-relaxed text-zinc-600">
            {processing
              ? 'Processing photo…'
              : 'JPG, PNG or WebP — large images are resized and compressed automatically.'}
          </p>
          {error && (
            <p role="alert" className="text-xs text-rose-400">
              {error}
            </p>
          )}
        </div>
      </div>

      {/* Hidden capture inputs */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-hidden
        tabIndex={-1}
        onChange={(e) => void pick(e)}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-hidden
        tabIndex={-1}
        onChange={(e) => void pick(e)}
      />

      <CameraCaptureModal
        open={camOpen}
        onClose={() => setCamOpen(false)}
        onCapture={handleCaptured}
        onFallbackPicker={handleFallbackPicker}
      />
    </div>
  )
}
