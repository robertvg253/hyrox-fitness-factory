/**
 * Sanitiza un parámetro de redirección interna (`next` / `redirectTo`)
 * para evitar open-redirects y permitir únicamente rutas internas seguras
 * (por ejemplo `/dashboard/competicion?invitacion=<id>`).
 */
export function sanitizeNextPath(
  raw: string | null | undefined,
  allowedPrefix = '/dashboard'
): string | null {
  if (!raw) return null
  const trimmed = raw.trim()

  // Bloquear URLs absolutas, protocol-relative (`//evil.com`) y backslashes
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    /[\r\n\t]/.test(trimmed)
  ) {
    return null
  }

  if (
    trimmed === allowedPrefix ||
    trimmed.startsWith(`${allowedPrefix}/`) ||
    trimmed.startsWith(`${allowedPrefix}?`) ||
    trimmed.startsWith(`${allowedPrefix}#`)
  ) {
    return trimmed
  }

  return null
}
