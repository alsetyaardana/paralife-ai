const DEFAULT_REDIRECT = '/app'

/**
 * Only internal, single-slash absolute paths are allowed as post-login
 * redirect targets. Rejects protocol-relative ("//host/x"), scheme-based
 * ("javascript:", "data:", "https://") and non-/app paths to prevent open
 * redirect / XSS via the `next` query parameter.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return DEFAULT_REDIRECT
  if (!next.startsWith('/') || next.startsWith('//')) return DEFAULT_REDIRECT
  if (!next.startsWith('/app')) return DEFAULT_REDIRECT
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x1f]/.test(next)) return DEFAULT_REDIRECT
  return next
}
