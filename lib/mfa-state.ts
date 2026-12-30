import { createHash } from 'node:crypto'
import * as z from 'zod'
import type { AccessStore, EmailCodeIssue, RateLimit } from './access-state'

export {
  EMAIL_CODE_RESEND_COOLDOWN_MS,
  EMAIL_CODE_SEND_LIMIT,
  EMAIL_CODE_TTL_SECONDS,
  WEBAUTHN_CHALLENGE_TTL_SECONDS,
  type EmailCodeIssue,
  type RateLimit,
} from './access-state'

export type MfaKv = AccessStore

const KEY_PREFIX = 'mfa:v1'

const keys = {
  session: (tokenHash: string) => `${KEY_PREFIX}:session:${tokenHash}`,
  rateLimit: (scope: string) => `${KEY_PREFIX}:rl:${scope}`,
  totpLastStep: (userId: string, secret: string) =>
    `${KEY_PREFIX}:totp:${userId}:${fingerprint(secret)}`,
  emailCode: (userId: string) => `${KEY_PREFIX}:email-code:${userId}`,
  webAuthnChallenge: (tokenHash: string) => `${KEY_PREFIX}:webauthn-challenge:${tokenHash}`,
}

function fingerprint(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 16)
}

export const mfaFactorSchema = z.enum(['authenticator', 'email', 'backup_code', 'security_key'])
export type MfaFactor = z.infer<typeof mfaFactorSchema>

const sessionVerificationSchema = z.object({
  userId: z.string().min(1),
  verifiedAt: z.number(),
  factor: mfaFactorSchema,
})
export type SessionMfaVerification = z.infer<typeof sessionVerificationSchema>

export const MFA_STEP_UP_MAX_AGE_MS = 10 * 60 * 1000

const DEFAULT_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60

export function hashSessionToken(sessionToken: string): string {
  return createHash('sha256').update(sessionToken).digest('hex')
}

export async function readSessionVerification(
  kv: MfaKv,
  tokenHash: string,
  userId: string
): Promise<SessionMfaVerification | null> {
  const record = sessionVerificationSchema.safeParse(
    await kv.getByName(keys.session(tokenHash)).readSession()
  )
  return record.success && record.data.userId === userId ? record.data : null
}

export async function readSessionVerificationOrNull(
  kv: MfaKv | null,
  tokenHash: string | null,
  userId: string
): Promise<SessionMfaVerification | null> {
  if (!kv || !tokenHash) return null
  try {
    return await readSessionVerification(kv, tokenHash, userId)
  } catch (error) {
    console.error('[mfa] failed to read session verification; treating as unverified', error)
    return null
  }
}

export async function recordSessionVerification(
  kv: MfaKv,
  tokenHash: string,
  input: { userId: string; factor: MfaFactor; now: number; sessionExpiresAt?: number | null }
): Promise<void> {
  const expiresAt = input.sessionExpiresAt ?? input.now + DEFAULT_SESSION_TTL_SECONDS * 1000
  if (expiresAt <= input.now) throw new Error('Cannot verify an expired session')
  const record: SessionMfaVerification = {
    userId: input.userId,
    verifiedAt: input.now,
    factor: input.factor,
  }
  await kv.getByName(keys.session(tokenHash)).verifySession(record, expiresAt)
}

export async function clearSessionVerification(kv: MfaKv, tokenHash: string): Promise<void> {
  await Promise.all([
    kv.getByName(keys.session(tokenHash)).clearSession(),
    kv.getByName(keys.webAuthnChallenge(tokenHash)).clearSession(),
  ])
}

export function isStepUpFresh(
  verification: SessionMfaVerification | null,
  now: number,
  maxAgeMs: number = MFA_STEP_UP_MAX_AGE_MS
): boolean {
  if (!verification) return false
  const age = now - verification.verifiedAt
  return age >= 0 && age <= maxAgeMs
}

export async function consumeRateLimit(
  kv: MfaKv,
  scope: string,
  limit: RateLimit
): Promise<boolean> {
  return (await kv.getByName(keys.rateLimit(scope)).consumeWindow(limit)) !== null
}

function attemptScope(input: { userId: string; ip: string }) {
  return `verify:${input.userId}:${createHash('sha256').update(input.ip).digest('hex')}`
}

const VERIFICATION_ATTEMPT_LIMITS = {
  perUserAndIp: { max: 5, windowSeconds: 15 * 60 },
  perUser: { max: 20, windowSeconds: 15 * 60 },
} satisfies Record<string, RateLimit>

export async function consumeVerificationAttempt(
  kv: MfaKv,
  input: { userId: string; ip: string }
): Promise<boolean> {
  const [byUserAndIp, byUser] = await Promise.all([
    consumeRateLimit(kv, attemptScope(input), VERIFICATION_ATTEMPT_LIMITS.perUserAndIp),
    consumeRateLimit(kv, `verify:${input.userId}`, VERIFICATION_ATTEMPT_LIMITS.perUser),
  ])
  return byUserAndIp && byUser
}

export async function resetVerificationAttempts(
  kv: MfaKv,
  input: { userId: string; ip: string }
): Promise<void> {
  await kv.getByName(keys.rateLimit(attemptScope(input))).resetWindow()
}

export async function claimTotpTimeStep(
  kv: MfaKv,
  input: { userId: string; secret: string; timeStep: number }
): Promise<boolean> {
  return kv.getByName(keys.totpLastStep(input.userId, input.secret)).claimStep(input.timeStep)
}

export async function issueEmailLoginCode(
  kv: MfaKv,
  input: { userId: string; codeHash: string },
  deliver: () => Promise<boolean>
): Promise<EmailCodeIssue | 'unavailable'> {
  const subject = kv.getByName(keys.emailCode(input.userId))
  const id = crypto.randomUUID()
  const reservation = await subject.reserveEmail(id)
  if (reservation !== 'reserved') return reservation
  const sent = await deliver().catch(() => false)
  const committed = await subject.finishEmail(id, sent ? input.codeHash : null)
  return sent && committed ? 'issued' : 'unavailable'
}

export async function consumeEmailLoginCode(
  kv: MfaKv,
  input: { userId: string; codeHash: string }
): Promise<boolean> {
  return kv.getByName(keys.emailCode(input.userId)).takeEmail(input.codeHash)
}

export async function storeWebAuthnChallenge(
  kv: MfaKv,
  tokenHash: string,
  input: { userId: string; challenge: string }
): Promise<void> {
  await kv.getByName(keys.webAuthnChallenge(tokenHash)).putChallenge(input)
}

export async function takeWebAuthnChallenge(
  kv: MfaKv,
  tokenHash: string,
  userId: string
): Promise<string | null> {
  return kv.getByName(keys.webAuthnChallenge(tokenHash)).takeChallenge(userId)
}
