import { getClientIp, detectHostingPlatform } from './client-ip'
import { cache } from 'react'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { getAccessStore } from '@/lib/access-store'
import {
  clearSessionVerification,
  consumeVerificationAttempt,
  hashSessionToken,
  isStepUpFresh,
  readSessionVerificationOrNull,
  recordSessionVerification,
  resetVerificationAttempts,
  type MfaFactor,
  type MfaKv,
  type SessionMfaVerification,
} from '@/lib/mfa-state'

const SESSION_COOKIE_NAMES = [
  '__Secure-next-auth.session-token',
  'next-auth.session-token',
] as const

export function sessionCookie() {
  const secure = process.env.NEXTAUTH_URL?.startsWith('https://') ?? false
  return { name: SESSION_COOKIE_NAMES[secure ? 0 : 1], secure }
}

export async function readSessionToken(): Promise<string | null> {
  try {
    const store = await cookies()
    for (const name of SESSION_COOKIE_NAMES) {
      const value = store.get(name)?.value
      if (value) return value
    }
    return null
  } catch {
    return null
  }
}

export async function readSessionTokenHash(): Promise<string | null> {
  const token = await readSessionToken()
  return token ? hashSessionToken(token) : null
}

export const getMfaKv = getAccessStore

export const getCurrentSessionVerification = cache(
  async (userId: string): Promise<SessionMfaVerification | null> =>
    readSessionVerificationOrNull(getMfaKv(), await readSessionTokenHash(), userId)
)

export async function recordCurrentSessionVerification(input: {
  userId: string
  factor: MfaFactor
  sessionExpires?: string
}): Promise<void> {
  const kv = getMfaKv()
  const tokenHash = await readSessionTokenHash()
  if (!kv || !tokenHash) throw new Error('MFA store or session token unavailable')
  const expiresAt = input.sessionExpires ? Date.parse(input.sessionExpires) : Number.NaN
  await recordSessionVerification(kv, tokenHash, {
    userId: input.userId,
    factor: input.factor,
    now: Date.now(),
    sessionExpiresAt: Number.isFinite(expiresAt) ? expiresAt : null,
  })
}

export async function clearSessionVerificationForToken(sessionToken: string): Promise<void> {
  const kv = getMfaKv()
  if (!kv) return
  try {
    await clearSessionVerification(kv, hashSessionToken(sessionToken))
  } catch (error) {
    console.error('[mfa] failed to clear session verification', error)
  }
}

export async function clearCurrentSessionVerification(): Promise<void> {
  const token = await readSessionToken()
  if (token) await clearSessionVerificationForToken(token)
}

export async function hasFreshMfa(input: {
  userId: string
  mfaEnabled: boolean
}): Promise<boolean> {
  if (!input.mfaEnabled) return true
  const verification = await getCurrentSessionVerification(input.userId)
  return isStepUpFresh(verification, Date.now())
}

export function mfaUnavailableResponse(): NextResponse {
  return NextResponse.json(
    { error: 'Verification is temporarily unavailable. Please try again shortly.' },
    { status: 503 }
  )
}

export function tooManyAttemptsResponse(): NextResponse {
  return NextResponse.json(
    { error: 'Too many verification attempts. Please try again later.' },
    { status: 429 }
  )
}

export function requestIp(request: Pick<Request, 'headers'>): string {
  return getClientIp(request.headers, detectHostingPlatform()) ?? 'unknown'
}

export async function limitVerificationAttempt(
  kv: MfaKv,
  userId: string,
  request: Request
): Promise<NextResponse | null> {
  try {
    const allowed = await consumeVerificationAttempt(kv, { userId, ip: requestIp(request) })
    return allowed ? null : tooManyAttemptsResponse()
  } catch (error) {
    console.error('[mfa] attempt limiter unavailable', error)
    return mfaUnavailableResponse()
  }
}

export async function resetVerificationAttemptLimit(
  kv: MfaKv,
  userId: string,
  request: Request
): Promise<void> {
  try {
    await resetVerificationAttempts(kv, { userId, ip: requestIp(request) })
  } catch (error) {
    console.error('[mfa] failed to reset attempt limiter', error)
  }
}
