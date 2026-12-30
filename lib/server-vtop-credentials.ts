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
import { getVTOPCredentialStore, type LegacyImportResult } from './vtop-credential-store'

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

export async function hasLegacyVTOPCookies(): Promise<boolean> {
  const store = await cookies()
  return LEGACY_VTOP_COOKIES.some(name => store.has(name))
}

export async function expireLegacyVTOPCookies(): Promise<void> {
  try {
    const store = await cookies()
    for (const name of LEGACY_VTOP_COOKIES) {
      if (store.has(name)) store.delete({ name, path: '/' })
    }
  } catch {}
}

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

async function migrateLegacyCookies(userId: string): Promise<boolean> {
  if (!(await hasLegacyVTOPCookies())) return false
  try {
    await importLegacyVTOPCookiesForUser(userId)
    return true
  } finally {
    await expireLegacyVTOPCookies()
  }
}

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
