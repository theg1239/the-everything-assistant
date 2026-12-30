import { createHash } from 'node:crypto'
import type { AccessStore, UserRateLimitConfig } from './access-state'
import { assertUserRateLimit, loadUserRateLimitConfig } from './user-rate-limiter'

export interface GuestQuotaConfig {
  perGuestLimit: number
  perIpLimit: number
  windowSeconds: number
}

export const GUEST_MESSAGE_LIMIT = 2

const positiveInt = (raw: string | undefined, fallback: number) => {
  const value = Number.parseInt(raw ?? '', 10)
  return Number.isFinite(value) && value > 0 ? value : fallback
}

export function loadGuestQuotaConfig(
  env: Record<string, string | undefined> = process.env
): GuestQuotaConfig {
  return {
    perGuestLimit: GUEST_MESSAGE_LIMIT,
    perIpLimit: positiveInt(env.GUEST_IP_DAILY_LIMIT, 20),
    windowSeconds: 24 * 60 * 60,
  }
}

export type GuestQuotaResult =
  | { allowed: true; guestCount: number; ipCount: number }
  | { allowed: false; reason: 'guest' | 'ip' }

export async function consumeGuestQuota(
  store: AccessStore,
  identity: { guestId: string; ip: string | null },
  config: GuestQuotaConfig,
  rateConfig: UserRateLimitConfig = loadUserRateLimitConfig()
): Promise<GuestQuotaResult> {
  const { windowSeconds } = config
  const { guestCount, rate } = await store
    .getByName(`user_rate_limit:guest:${identity.guestId}`)
    .consumeChat(rateConfig, { max: config.perGuestLimit, windowSeconds })
  if (!guestCount) return { allowed: false, reason: 'guest' }

  // Only eligible cookies spend a shared IP slot. An IP rejection still spends the cookie slot.
  const ipHash = createHash('sha256')
    .update(identity.ip ?? 'unknown')
    .digest('hex')
  const ipCount = await store
    .getByName(`guest_quota:ip:${ipHash}`)
    .consumeWindow({ max: config.perIpLimit, windowSeconds })
  if (!ipCount) return { allowed: false, reason: 'ip' }
  if (rateConfig.enabled) {
    if (!rate) throw new Error('Missing guest rate limit decision')
    assertUserRateLimit(rate)
  }
  return { allowed: true, guestCount, ipCount }
}

export type HostingPlatform = 'cloudflare' | 'other'

export function detectHostingPlatform(): HostingPlatform {
  if (typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers') {
    return 'cloudflare'
  }
  return 'other'
}

const IP_PATTERN = /^[0-9a-f:.]{2,45}$/i

const cleanIp = (value: string | null | undefined): string | null => {
  const ip = value?.trim()
  return ip && IP_PATTERN.test(ip) ? ip.toLowerCase() : null
}

/**
 * Cloudflare overwrites CF-Connecting-IP. On Node trust the nearest proxy hop.
 */
export function getClientIp(headers: Headers, platform: HostingPlatform): string | null {
  switch (platform) {
    case 'cloudflare':
      return cleanIp(headers.get('cf-connecting-ip'))
    case 'other':
      return (
        cleanIp(headers.get('x-forwarded-for')?.split(',').at(-1)) ??
        cleanIp(headers.get('x-real-ip'))
      )
  }
}

// ---------------------------------------------------------------------------
// Signed guest cookie: `<id>.<base64url(HMAC-SHA256(secret, "guest:" + id))>`.
// ---------------------------------------------------------------------------

const GUEST_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/

const encoder = new TextEncoder()

function base64UrlEncode(bytes: ArrayBuffer): string {
  let binary = ''
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlDecode(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null
  try {
    const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

const hmacKey = (secret: string) =>
  crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ])

export function createGuestId(): string {
  return crypto.randomUUID().replace(/-/g, '')
}

export async function signGuestId(guestId: string, secret: string): Promise<string> {
  const signature = await crypto.subtle.sign(
    'HMAC',
    await hmacKey(secret),
    encoder.encode(`guest:${guestId}`)
  )
  return `${guestId}.${base64UrlEncode(signature)}`
}

/** The guest id when the cookie value carries a valid signature, else null. */
export async function verifyGuestCookie(
  value: string | null | undefined,
  secret: string
): Promise<string | null> {
  if (!value) return null
  const [guestId, signature, ...rest] = value.split('.')
  if (!guestId || !signature || rest.length > 0 || !GUEST_ID_PATTERN.test(guestId)) return null
  const signatureBytes = base64UrlDecode(signature)
  if (!signatureBytes) return null
  // subtle.verify compares in constant time.
  const valid = await crypto.subtle.verify(
    'HMAC',
    await hmacKey(secret),
    signatureBytes,
    encoder.encode(`guest:${guestId}`)
  )
  return valid ? guestId : null
}
