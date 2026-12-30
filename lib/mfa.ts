import { createGuardrails, generateSecret, generateURI, verifySync } from 'otplib'
import { createHash, createHmac, randomBytes, randomInt } from 'crypto'
import { hexEquals } from './code-hash'
import qrcode from 'qrcode'
import { getClientIp, detectHostingPlatform } from './client-ip'

export const TOTP_PERIOD_SECONDS = 30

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

export function matchTOTP(token: string, secret: string): { timeStep: number } | null {
  try {
    const result = verifySync({
      token,
      secret,
      period: TOTP_PERIOD_SECONDS,
      epochTolerance: TOTP_PERIOD_SECONDS,
      guardrails: LEGACY_SECRET_GUARDRAILS,
    })
    return result.valid && 'timeStep' in result ? { timeStep: result.timeStep } : null
  } catch {
    return null
  }
}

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

const PEPPERED_BACKUP_CODE_PREFIX = 'hmac1$'

export function getMfaPepper(): string {
  const pepper = process.env.MFA_BACKUP_CODE_PEPPER?.trim() || process.env.NEXTAUTH_SECRET?.trim()
  if (!pepper) {
    throw new Error('MFA_BACKUP_CODE_PEPPER (or NEXTAUTH_SECRET) must be set to hash MFA codes')
  }
  return pepper
}

export function normalizeBackupCode(code: string): string {
  return code.replace(/[\s-]/g, '').toUpperCase()
}

function hmacHex(pepper: string, purpose: string, value: string): string {
  return createHmac('sha256', pepper).update(`${purpose}:${value}`).digest('hex')
}

function legacyBackupCodeHash(code: string): string {
  return createHash('sha256').update(code).digest('hex')
}

function hashBackupCode(code: string, pepper: string): string {
  return PEPPERED_BACKUP_CODE_PREFIX + hmacHex(pepper, 'backup-code', normalizeBackupCode(code))
}

export function hashBackupCodes(codes: string[], pepper: string): string[] {
  return codes.map(code => hashBackupCode(code, pepper))
}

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

export function generateEmailCode(): string {
  return randomInt(100000, 1000000).toString()
}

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
