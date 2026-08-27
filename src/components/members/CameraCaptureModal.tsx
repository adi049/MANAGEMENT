import { useEffect, useRef, useState } from 'react'
import { Camera, ImageUp, Loader2, RefreshCw } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'

/** True when this browser/context can open a real camera stream. */
export function supportsGetUserMedia(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices !== 'undefined' &&
    typeof navigator.mediaDevices.getUserMedia === 'function'
  )
}

/** Plain-language mapping for getUserMedia failures. */
function cameraErrorMessage(err: unknown): string {
  const name = err instanceof DOMException ? err.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera permission was denied. Allow camera access for this site in your browser, or use the device photo picker instead.'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'No camera was found on this device.'
    case 'NotReadableError':
    case 'TrackStartError':
      return 'The camera is being used by another application. Close it there and try again.'
    case 'AbortError':
      return 'The camera could not be started. Please try again.'
    default:
      return 'Could not open the camera on this device.'
  }
}

/**
 * Camera capture dialog (desktop-capable): requests the camera ONLY after the
 * user clicked "Use camera", prefers the rear (environment) camera with a safe
 * fallback, captures one frame to a canvas and hands a JPEG File to the
 * caller's existing preparePhoto() pipeline. Every MediaStream track is
 * stopped on close, cancel, unmount and immediately after capture.
 */
export function CameraCaptureModal({
  open,
  onClose,
  onCapture,
  onFallbackPicker,
}: {
  open: boolean
  onClose: () => void
  /** Captured frame as a File — the parent feeds it into preparePhoto(). */
  onCapture: (file: File) => void
  /** Offered after a failure: closes the modal and opens the native file/camera picker. */
  onFallbackPicker: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [phase, setPhase] = useState<'starting' | 'live' | 'error'>('starting')
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }

  // Acquire the stream only while the modal is open (i.e. after the explicit
  // "Use camera" click) and release it on every exit path.
  useEffect(() => {
    if (!open) return
    let cancelled = false
    setPhase('starting')
    setError(null)

    navigator.mediaDevices
      .getUserMedia({
        // `ideal` (not `exact`): prefer the rear camera, fall back to any camera.
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      .then(async (stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        try {
          await video.play()
        } catch {
          // muted + playsInline autoplay is allowed everywhere we support
        }
        if (!cancelled) setPhase('live')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(cameraErrorMessage(err))
        setPhase('error')
      })

    return () => {
      cancelled = true
      stopStream()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stopStream is ref-based and stable
  }, [open, attempt])

  const capture = async () => {
    const video = videoRef.current
    if (!streamRef.current || !video || video.videoWidth === 0) return

    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0)

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.95),
    )
    if (!blob) {
      setError('Could not read the camera image. Please try again.')
      return
    }

    stopStream() // release the camera the instant the frame is captured
    onCapture(new File([blob], 'camera-photo.jpg', { type: 'image/jpeg' }))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Take a photo"
      description="The camera turns on only after you allow access and turns off as soon as this dialog closes."
      width="md"
      footer={
        phase === 'error' ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="ghost" onClick={onFallbackPicker}>
              <ImageUp className="h-4 w-4" aria-hidden />
              Use device photo picker
            </Button>
            <Button variant="primary" onClick={() => setAttempt((a) => a + 1)}>
              <RefreshCw className="h-4 w-4" aria-hidden />
              Retry
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void capture()}
              disabled={phase !== 'live'}
            >
              <Camera className="h-4 w-4" aria-hidden />
              Capture photo
            </Button>
          </>
        )
      }
    >
      <div className="relative overflow-hidden rounded-xl border border-white/[0.08] bg-black">
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          className="h-auto max-h-[55dvh] w-full object-contain"
        />
        {phase === 'starting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-zinc-400">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
            <p className="text-[13px]">Starting camera…</p>
          </div>
        )}
      </div>
      {phase === 'error' && error && (
        <p role="alert" className="mt-3 text-sm leading-relaxed text-rose-400">
          {error}
        </p>
      )}
    </Modal>
  )
}
