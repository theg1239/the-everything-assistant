import { cookies } from 'next/headers'
import { logSecurityEvent } from '@/lib/mfa'
import { prisma } from '@/lib/prisma'
import { VTOPCredentialsConfigError } from './vtop-credential-crypto'
import {
  LEGACY_VTOP_COOKIES,
  LEGACY_VTOP_CREDENTIALS_COOKIE,
  LEGACY_VTOP_MASTER_KEY_COOKIE,
  type VTOPCredentialStatus,
} from './vtop-credential-schema'
import {
  getVTOPCredentialStore,
  type LegacyImportResult,
  type VTOPCredentials,
} from './vtop-credential-store'

/**
 * Request-scoped VTOP credential access for the signed-in `auth()` user, on top of the
 * encrypted server store (lib/vtop-credential-store.ts). Server-only.
 *
 * Also performs the one-time migration of the pre-server-storage cookies
 * (`vtop_linked_credentials` + `vtop_master_key`): if the user has no server record but the
 * request carries both cookies, they are decrypted here, saved under this user (subject to
 * `isPlausibleLegacyImport`, never over an existing record), and expired when the context
 * allows setting cookies (route handlers / server actions; in RSC the next
 * `GET /api/user/vtop-credentials` clears them).
 */

function logFailure(operation: string, error: unknown) {
  if (error instanceof VTOPCredentialsConfigError) {
    console.error(`[vtop-credentials] ${operation} failed: ${error.message}`)
  } else {
    console.error(
      `[vtop-credentials] ${operation} failed:`,
      error instanceof Error ? error.name : 'unknown error'
    )
  }
}

async function readLegacyCookies() {
  const store = await cookies()
  return {
    credentialsCookie: store.get(LEGACY_VTOP_CREDENTIALS_COOKIE)?.value,
    masterKeyCookie: store.get(LEGACY_VTOP_MASTER_KEY_COOKIE)?.value,
  }
}

/** True if the request still carries either legacy cookie. */
export async function hasLegacyVTOPCookies(): Promise<boolean> {
  const store = await cookies()
  return LEGACY_VTOP_COOKIES.some(name => store.has(name))
}

/**
 * Expires both legacy cookies via `next/headers`. Works in route handlers (before the response
 * is returned) and server actions; a no-op where cookies are read-only (RSC).
 */
export async function expireLegacyVTOPCookies(): Promise<void> {
  try {
    const store = await cookies()
    for (const name of LEGACY_VTOP_COOKIES) {
      if (store.has(name)) store.delete({ name, path: '/' })
    }
  } catch {
    // Read-only cookie context (Server Component render): cleared by the next API call instead.
  }
}

/**
 * Imports the request's legacy cookies for `userId` when it has no server record.
 * Does NOT expire the cookies; callers do that (route handlers on their response).
 */
export async function importLegacyVTOPCookiesForUser(
  userId: string,
  request?: Request
): Promise<LegacyImportResult> {
  const legacy = await readLegacyCookies()
  if (!legacy.credentialsCookie || !legacy.masterKeyCookie) {
    return { status: 'skipped', reason: 'absent' }
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { created_at: true },
  })
  if (!user) return { status: 'skipped', reason: 'implausible' }
  const result = await getVTOPCredentialStore().importLegacy(userId, legacy, {
    createdAt: user.created_at,
  })
  if (result.status === 'imported') {
    await logSecurityEvent(userId, 'vtop_credentials_imported_from_cookie', {}, request)
  }
  return result
}

/** Imports and expires legacy cookies. Returns whether a migration was attempted. */
async function migrateLegacyCookies(userId: string): Promise<boolean> {
  if (!(await hasLegacyVTOPCookies())) return false
  try {
    await importLegacyVTOPCookiesForUser(userId)
    return true
  } finally {
    await expireLegacyVTOPCookies()
  }
}

/**
 * Decrypted credentials of `userId` (migrating this request's legacy cookies first if needed),
 * or null. For callers that already authenticated the request and hold the user id: it skips
 * the extra `auth()` (not memoised in route handlers / server actions). Never throws: failures
 * are logged without secrets. Server-side use only.
 */
export async function getUserVTOPCredentials(userId: string): Promise<VTOPCredentials | null> {
  try {
    const store = getVTOPCredentialStore()
    const stored = await store.get(userId)
    if (stored) return stored
    return (await migrateLegacyCookies(userId)) ? await store.get(userId) : null
  } catch (error) {
    logFailure('reading credentials', error)
    return null
  }
}

/** Link status of `userId` (migrating legacy cookies first if needed). Never throws. */
export async function getUserVTOPCredentialStatus(userId: string): Promise<VTOPCredentialStatus> {
  try {
    const store = getVTOPCredentialStore()
    const current = await store.status(userId)
    if (current.linked || !(await migrateLegacyCookies(userId))) return current
    return await store.status(userId)
  } catch (error) {
    logFailure('reading link status', error)
    return { linked: false }
  }
}
