import { createGuardrails, generateSecret, generateURI, verifySync } from 'otplib'
import { createHash, createHmac, randomBytes, randomInt } from 'crypto'
import { hexEquals } from './code-hash'
import qrcode from 'qrcode'
import { getClientIp, detectHostingPlatform } from './guest-quota'

export const TOTP_PERIOD_SECONDS = 30

// otplib v12 generated 10-byte secrets by default; v13 rejects anything under
// 16 bytes. Relax the floor for verification so already-enrolled users keep
// working. New secrets are always generated at the RFC-recommended 20 bytes.
const LEGACY_SECRET_GUARDRAILS = createGuardrails({ MIN_SECRET_BYTES: 10 })

export function generateTOTPSecret(): string {
  return generateSecret({ length: 20 })
}

export function generateTOTPUri(secret: string, label: string, issuer: string): string {
  return generateURI({ issuer, label, secret, period: TOTP_PERIOD_SECONDS })
}

export async function generateQRCode(
  secret: string,
  userEmail: string,
  serviceName: string = 'The Everything Assistant'
): Promise<string> {
  return await qrcode.toDataURL(generateTOTPUri(secret, userEmail, serviceName))
}

/**
 * Verifies a TOTP code (±1 step of drift) and returns the time step it matched, so the caller
 * can reject replays of an already-accepted step (see `claimTotpTimeStep` in `lib/mfa-state`).
 */
export function matchTOTP(token: string, secret: string): { timeStep: number } | null {
  try {
    const result = verifySync({
      token,
      secret,
      period: TOTP_PERIOD_SECONDS,
      // ±1 step, matching the previous `window: 1` behaviour.
      epochTolerance: TOTP_PERIOD_SECONDS,
      guardrails: LEGACY_SECRET_GUARDRAILS,
    })
    // TOTP results always carry `timeStep` (the step counter that matched); the HOTP arm of
    // otplib's union never applies here, and is rejected rather than trusted.
    return result.valid && 'timeStep' in result ? { timeStep: result.timeStep } : null
  } catch {
    // Malformed tokens/secrets throw in v13; treat them as a failed check.
    return null
  }
}

/** Stateless TOTP check. Login/step-up paths must use {@link matchTOTP} plus replay protection. */
export function verifyTOTP(token: string, secret: string): boolean {
  return matchTOTP(token, secret) !== null
}

export function generateBackupCodes(count: number = 10): string[] {
  const codes: string[] = []
  for (let i = 0; i < count; i++) {
    const code = randomBytes(4).toString('hex').toUpperCase()
    codes.push(code)
  }
  return codes
}

/** Prefix of peppered (HMAC-SHA256) backup-code hashes; unprefixed hex is legacy plain SHA-256. */
const PEPPERED_BACKUP_CODE_PREFIX = 'hmac1$'

/**
 * Server-side secret mixed into backup-code and email-code hashes, so a database leak alone
 * doesn't let an attacker brute-force the (low-entropy) codes offline.
 */
export function getMfaPepper(): string {
  const pepper = process.env.MFA_BACKUP_CODE_PEPPER?.trim() || process.env.NEXTAUTH_SECRET?.trim()
  if (!pepper) {
    throw new Error('MFA_BACKUP_CODE_PEPPER (or NEXTAUTH_SECRET) must be set to hash MFA codes')
  }
  return pepper
}

/** Users may type backup codes in lower case or with spaces/dashes. */
export function normalizeBackupCode(code: string): string {
  return code.replace(/[\s-]/g, '').toUpperCase()
}

function hmacHex(pepper: string, purpose: string, value: string): string {
  return createHmac('sha256', pepper).update(`${purpose}:${value}`).digest('hex')
}

function legacyBackupCodeHash(code: string): string {
  return createHash('sha256').update(code).digest('hex')
}

export function hashBackupCode(code: string, pepper: string): string {
  return PEPPERED_BACKUP_CODE_PREFIX + hmacHex(pepper, 'backup-code', normalizeBackupCode(code))
}

export function hashBackupCodes(codes: string[], pepper: string): string[] {
  return codes.map(code => hashBackupCode(code, pepper))
}

/**
 * Finds `code` among the stored hashes: peppered `hmac1$…` entries and legacy plain SHA-256
 * entries (written before peppering) are both accepted. Returns the matching index, or `null`.
 * The caller removes that entry (codes are single-use), which retires a legacy hash on use;
 * regenerating the codes replaces any remaining legacy hashes with peppered ones.
 */
export function findBackupCode(
  code: string,
  hashedCodes: readonly string[],
  pepper: string
): { index: number; legacy: boolean } | null {
  const normalized = normalizeBackupCode(code)
  if (!normalized) return null
  const peppered = hmacHex(pepper, 'backup-code', normalized)
  const legacy = legacyBackupCodeHash(normalized)
  for (const [index, stored] of hashedCodes.entries()) {
    if (stored.startsWith(PEPPERED_BACKUP_CODE_PREFIX)) {
      if (hexEquals(stored.slice(PEPPERED_BACKUP_CODE_PREFIX.length), peppered)) {
        return { index, legacy: false }
      }
    } else if (hexEquals(stored, legacy)) {
      return { index, legacy: true }
    }
  }
  return null
}

export function isLegacyBackupCodeHash(hash: string): boolean {
  return !hash.startsWith(PEPPERED_BACKUP_CODE_PREFIX)
}

/** A uniformly random 6-digit code from the CSPRNG. */
export function generateEmailCode(): string {
  return randomInt(100000, 1000000).toString()
}

/** Peppered hash of an emailed login code. */
export function hashEmailCode(code: string, pepper: string): string {
  return hmacHex(pepper, 'email-code', code.trim())
}

export async function logSecurityEvent(
  userId: string,
  action: string,
  details: Record<string, unknown> = {},
  request?: Pick<Request, 'headers'>
) {
  try {
    const { prisma } = await import('./prisma')

    const ipAddress = request && getClientIp(request.headers, detectHostingPlatform())
    const userAgent = request?.headers.get('user-agent') || 'unknown'

    await prisma.securityLog.create({
      data: {
        userId,
        event: action,
        method: typeof details.method === 'string' ? details.method : null,
        ipAddress: ipAddress ?? 'unknown',
        userAgent,
      },
    })
  } catch (error) {
    console.error('Error logging security event:', error)
  }
}
