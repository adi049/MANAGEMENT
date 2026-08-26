/** Small, composable validators shared by all forms. */

export function required(value: string): string | null {
  return value.trim().length > 0 ? null : 'This field is required.'
}

export function email(value: string): string | null {
  if (!value.trim()) return 'This field is required.'
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
    ? null
    : 'Enter a valid email address.'
}

/** Optional field: only validates when something was entered. */
export function optionalEmail(value: string): string | null {
  if (!value.trim()) return null
  return email(value)
}

/**
 * Sensible phone validation: 7–15 digits, allowing leading "+",
 * spaces, dashes and parentheses for readability.
 */
export function phone(value: string): string | null {
  const v = value.trim()
  if (!v) return 'This field is required.'
  if (!/^\+?[\d\s()-]+$/.test(v)) return 'Enter a valid phone number.'
  const digits = v.replace(/\D/g, '')
  return digits.length >= 7 && digits.length <= 15 ? null : 'Enter a valid phone number.'
}

export function optionalPhone(value: string): string | null {
  if (!value.trim()) return null
  return phone(value)
}

export function minLength(min: number) {
  return (value: string): string | null =>
    value.length >= min ? null : `Must be at least ${min} characters.`
}
