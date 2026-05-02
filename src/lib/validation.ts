export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export const LIMITS = {
  displayName: 80,
  groupName: 80,
  beanName: 100,
  beanMeta: 100,
  beanNotes: 500,
  settlementNote: 200,
  weightGrams: 5000,
  priceCents: 100000,
  settlementCents: 1000000,
}

export function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const INTERNAL_ERROR_PATTERNS = [
  /violates/i,
  /constraint/i,
  /row-level security/i,
  /permission denied/i,
  /duplicate key/i,
  /invalid input syntax/i,
  /relation .* does not exist/i,
  /column .* does not exist/i,
  /schema cache/i,
]

export function publicErrorMessage(error: unknown, fallback: string): string {
  const message = typeof error === 'object' && error !== null && 'message' in error
    ? String((error as { message?: unknown }).message ?? '')
    : ''

  if (!message || message.length > 180) return fallback
  if (INTERNAL_ERROR_PATTERNS.some(pattern => pattern.test(message))) return fallback
  return message
}

export function jsonPublicError(status: number, error: unknown, fallback: string) {
  return json(status, { error: publicErrorMessage(error, fallback) })
}

export async function readJsonObject(request: Request): Promise<Record<string, unknown> | Response> {
  try {
    const body = await request.json()
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return json(400, { error: 'Invalid JSON payload' })
    }
    return body as Record<string, unknown>
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }
}

export function cleanOptionalString(value: unknown, maxLength: number, label: string): string | null | Response {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string') return json(400, { error: `${label} must be text` })
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.length > maxLength) {
    return json(400, { error: `${label} must be ${maxLength} characters or fewer` })
  }
  return trimmed
}

export function requireString(value: unknown, maxLength: number, label: string): string | Response {
  if (typeof value !== 'string') return json(400, { error: `${label} is required` })
  const trimmed = value.trim()
  if (!trimmed) return json(400, { error: `${label} is required` })
  if (trimmed.length > maxLength) {
    return json(400, { error: `${label} must be ${maxLength} characters or fewer` })
  }
  return trimmed
}

export function requireUuid(value: unknown, label: string): string | Response {
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    return json(400, { error: `${label} must be a valid id` })
  }
  return value
}

export function requirePositiveInteger(value: unknown, max: number, label: string): number | Response {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0 || value > max) {
    return json(400, { error: `${label} must be a positive integer no greater than ${max}` })
  }
  return value
}
