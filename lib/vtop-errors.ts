import { isRecord } from '@/lib/json'

export const STALE_CREDENTIAL_ERROR_KINDS: ReadonlySet<string> = new Set([
  'invalid_credentials',
  'login_failed',
  'missing_credentials',
])

export const AUTH_REJECTED_ERROR_KINDS: ReadonlySet<string> = new Set([
  'invalid_credentials',
  'login_failed',
  'account_locked',
])

export type VtopFailure = 'none' | 'auth_rejected' | 'needs_credentials' | 'other'

const errorKindOf = (result: Record<string, unknown>) =>
  typeof result.errorKind === 'string' ? result.errorKind : undefined

export function classifyVtopFailure(result: unknown): VtopFailure {
  if (!isRecord(result)) return 'none'
  const kind = errorKindOf(result)
  if (kind !== undefined && AUTH_REJECTED_ERROR_KINDS.has(kind)) return 'auth_rejected'
  if (result.requiresCredentials === true) return 'needs_credentials'
  if (result.success === false) return 'other'
  return 'none'
}

export const rejectedStoredCredentials = (result: unknown): boolean => {
  if (!isRecord(result)) return false
  const kind = errorKindOf(result)
  return kind !== undefined && STALE_CREDENTIAL_ERROR_KINDS.has(kind)
}

export const requiresVtopCredentials = (result: unknown): boolean =>
  isRecord(result) && (result.requiresCredentials === true || rejectedStoredCredentials(result))
