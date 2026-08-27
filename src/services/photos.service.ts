import { supabase } from '../lib/supabase'
import {
  MEMBER_PHOTOS_BUCKET,
  PHOTO_JPEG_QUALITY,
  PHOTO_MAX_DIMENSION,
  PHOTO_MAX_RAW_BYTES,
  PHOTO_MIME_TYPES,
  PHOTO_SIGNED_URL_TTL_S,
  PHOTO_URL_CACHE_TTL_MS,
} from '../lib/constants'

/**
 * Member photo service — private bucket, no public URLs.
 *
 * Verified backend facts (2026-08-25):
 *  - Bucket `member-photos` exists.
 *  - storage.objects policies: authenticated INSERT / SELECT / UPDATE / DELETE
 *    are path-scoped to the caller's business and member photo prefix.
 *
 * Object paths follow `{business_id}/{member_id}/{uuid}.jpg` so a future
 * path-prefix policy is a one-line change, and so old photos can be cleaned up.
 */

export interface PreparedPhoto {
  blob: Blob
  previewUrl: string // local object URL for immediate preview
}

const ACCEPTED_TYPES: readonly string[] = PHOTO_MIME_TYPES

export function describePhotoFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return 'Unsupported format. Use a JPG, PNG or WebP image.'
  }

  if (file.size > PHOTO_MAX_RAW_BYTES) {
    return `Image is too large (max ${Math.round(
      PHOTO_MAX_RAW_BYTES / (1024 * 1024),
    )} MB before compression).`
  }

  return null
}

/**
 * Validate + downscale on a canvas (longest edge ≤ PHOTO_MAX_DIMENSION) and
 * re-encode as JPEG (strips EXIF/geolocation metadata in the process).
 * Falls back to the raw file only if the browser can't decode the image.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const error = describePhotoFile(file)

  if (error) throw new Error(error)

  try {
    const bitmap = await createImageBitmap(file)

    const scale = Math.min(
      1,
      PHOTO_MAX_DIMENSION / Math.max(bitmap.width, bitmap.height),
    )

    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const ctx = canvas.getContext('2d')

    if (!ctx) throw new Error('canvas-unavailable')

    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', PHOTO_JPEG_QUALITY),
    )

    if (!blob) throw new Error('encode-failed')

    return {
      blob,
      previewUrl: URL.createObjectURL(blob),
    }
  } catch (err) {
    // Non-image decodes / exotic formats: reject rather than uploading raw junk.
    console.warn('[photos.service] compression failed:', err)
    throw new Error('Could not process this image. Try a different photo.')
  }
}

/** Upload path convention: <business_id>/<member_id>/<uuid>.jpg */
export async function uploadMemberPhoto(
  businessId: string,
  memberId: string,
  photo: PreparedPhoto,
): Promise<{ path: string | null; error: string | null }> {
  const path = `${businessId}/${memberId}/${crypto.randomUUID()}.jpg`

  const { error } = await supabase.storage
    .from(MEMBER_PHOTOS_BUCKET)
    .upload(path, photo.blob, {
      contentType: 'image/jpeg',
      upsert: false,
      cacheControl: '3600',
    })

  if (error) {
    console.error('[photos.service] upload failed:', {
      code: error.statusCode,
      name: error.name,
      message: error.message,
      path,
    })

    const message = error.message.toLowerCase()

    if (error.statusCode === '401' || message.includes('jwt')) {
      return {
        path: null,
        error: 'Your session has expired. Please log in again.',
      }
    }

    if (
      error.statusCode === '403' ||
      message.includes('row-level security') ||
      message.includes('not allowed')
    ) {
      return {
        path: null,
        error: 'Photo storage permission was rejected. The photo was not saved.',
      }
    }

    if (
      error.statusCode === '413' ||
      message.includes('too large') ||
      message.includes('payload')
    ) {
      return {
        path: null,
        error: 'This photo is too large for the photo storage limit.',
      }
    }

    if (
      message.includes('bucket') &&
      (message.includes('not found') || message.includes('does not exist'))
    ) {
      return {
        path: null,
        error:
          'Member photo storage is unavailable. Please contact the administrator.',
      }
    }

    return {
      path: null,
      error: 'Photo upload failed. Please try again.',
    }
  }

  return {
    path,
    error: null,
  }
}

/** Best-effort removal of an old photo object (replace/remove flows). */
export async function removeMemberPhoto(
  path: string | null | undefined,
): Promise<void> {
  if (!path) return

  const { error } = await supabase.storage
    .from(MEMBER_PHOTOS_BUCKET)
    .remove([path])

  if (error) {
    console.warn('[photos.service] remove failed (non-fatal):', error)
  }
}

/**
 * Removal that REPORTS failure (used after permanent member deletion, so the
 * UI can tell the owner the file needs manual cleanup). Same policy, no new
 * capabilities.
 */
export async function removeMemberPhotoStrict(
  path: string,
): Promise<boolean> {
  const { error } = await supabase.storage
    .from(MEMBER_PHOTOS_BUCKET)
    .remove([path])

  if (error) {
    console.error(
      '[photos.service] post-delete photo cleanup failed:',
      error,
    )
    return false
  }

  return true
}

// ── Signed URL cache (private bucket rendering) ─────────────────────────────

interface CacheEntry {
  url: string
  expiresAt: number
}

const urlCache = new Map<string, CacheEntry>()

/** Returns a signed URL valid for ~1h, cached in memory. */
export async function getPhotoUrl(
  path: string,
): Promise<string | null> {
  const cached = urlCache.get(path)

  if (cached && cached.expiresAt > Date.now()) {
    return cached.url
  }

  const { data, error } = await supabase.storage
    .from(MEMBER_PHOTOS_BUCKET)
    .createSignedUrl(path, PHOTO_SIGNED_URL_TTL_S)

  if (error || !data?.signedUrl) {
    console.warn('[photos.service] sign failed:', error)
    return null
  }

  urlCache.set(path, {
    url: data.signedUrl,
    expiresAt: Date.now() + PHOTO_URL_CACHE_TTL_MS,
  })

  return data.signedUrl
}

/** Batch-warms the cache for a page of members. */
export async function prefetchPhotoUrls(
  paths: string[],
): Promise<void> {
  const missing = paths.filter((p) => {
    const cached = urlCache.get(p)
    return !cached || cached.expiresAt <= Date.now()
  })

  if (missing.length === 0) return

  const { data, error } = await supabase.storage
    .from(MEMBER_PHOTOS_BUCKET)
    .createSignedUrls(missing, PHOTO_SIGNED_URL_TTL_S)

  if (error || !data) {
    console.warn('[photos.service] batch sign failed:', error)
    return
  }

  for (const entry of data) {
    if (entry.path && entry.signedUrl) {
      urlCache.set(entry.path, {
        url: entry.signedUrl,
        expiresAt: Date.now() + PHOTO_URL_CACHE_TTL_MS,
      })
    }
  }
}

export function peekPhotoUrl(path: string): string | null {
  const cached = urlCache.get(path)

  return cached && cached.expiresAt > Date.now()
    ? cached.url
    : null
}