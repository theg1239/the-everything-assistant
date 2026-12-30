/**
 * Cloudflare Turnstile verification and short-lived HMAC-signed proof cookies
 * for guest chat. Uses only Web Crypto + Fetch so it runs identically on Node
 * and Cloudflare Workers.
 *
 * - Production fails closed when `TURNSTILE_SECRET_KEY` is missing.
 * - Non-production falls back to Cloudflare's documented always-pass test keys
 *   when env vars are unset.
 * - After one successful Turnstile verification, the server issues a short-lived
 *   signed proof cookie bound to `guestId` so subsequent messages skip Turnstile.
 */

export const TURNSTILE_TEST_SITE_KEY_PASS = '1x00000000000000000000AA'
export const TURNSTILE_TEST_SECRET_KEY_PASS = '1x0000000000000000000000000000000AA'
export const TURNSTILE_TEST_SECRET_KEY_FAIL = '2x0000000000000000000000000000000AA'

export const TURNSTILE_SITEVERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export const GUEST_PROOF_COOKIE = 'tea_guest_proof'
/** Short-lived proof validity after one Turnstile pass (30 minutes). */
export const GUEST_PROOF_TTL_SECONDS = 30 * 60

export interface TurnstileConfig {
  secretKey: string | null
  isTestKey: boolean
  isProduction: boolean
}

export function loadTurnstileConfig(
  env: Record<string, string | undefined> = process.env
): TurnstileConfig {
  const isProduction = env.NODE_ENV === 'production'
  const configured = env.TURNSTILE_SECRET_KEY?.trim()
  if (configured) {
    return {
      secretKey: configured,
      isTestKey:
        configured === TURNSTILE_TEST_SECRET_KEY_PASS ||
        configured === TURNSTILE_TEST_SECRET_KEY_FAIL,
      isProduction,
    }
  }
  if (isProduction) {
    // Fail closed in production when the secret is missing.
    return { secretKey: null, isTestKey: false, isProduction: true }
  }
  return {
    secretKey: TURNSTILE_TEST_SECRET_KEY_PASS,
    isTestKey: true,
    isProduction: false,
  }
}

export function getPublicTurnstileSiteKey(
  env: Record<string, string | undefined> = process.env
): string | null {
  const configured = env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()
  if (configured) return configured
  if (env.NODE_ENV === 'production') return null
  return TURNSTILE_TEST_SITE_KEY_PASS
}

export type TurnstileVerifyResult =
  | { ok: true }
  | { ok: false; reason: 'missing_secret' | 'missing_token' | 'rejected' | 'network_error'; codes?: string[] }

export type TurnstileFetch = (input: string, init?: RequestInit) => Promise<Response>

export async function verifyTurnstileToken(params: {
  token: string | null | undefined
  remoteIp?: string | null
  config: TurnstileConfig
  fetchImpl?: TurnstileFetch
  timeoutMs?: number
}): Promise<TurnstileVerifyResult> {
  const { token, remoteIp, config, fetchImpl = fetch, timeoutMs = 5000 } = params

  if (!config.secretKey) {
    return { ok: false, reason: 'missing_secret' }
  }

  const cleanToken = token?.trim()
  if (!cleanToken || cleanToken.length > 2048) {
    return { ok: false, reason: 'missing_token' }
  }

  const form = new URLSearchParams()
  form.set('secret', config.secretKey)
  form.set('response', cleanToken)
  if (remoteIp) form.set('remoteip', remoteIp)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetchImpl(TURNSTILE_SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: controller.signal,
    })
    if (!res.ok) {
      return { ok: false, reason: 'network_error' }
    }
    const data: unknown = await res.json().catch(() => null)
    if (
      typeof data === 'object' &&
      data !== null &&
      'success' in data &&
      (data as { success?: unknown }).success === true
    ) {
      return { ok: true }
    }
    const rawCodes =
      typeof data === 'object' && data !== null && 'error-codes' in data
        ? (data as { 'error-codes'?: unknown })['error-codes']
        : undefined
    const codes = Array.isArray(rawCodes)
      ? rawCodes.filter((c): c is string => typeof c === 'string')
      : undefined
    return { ok: false, reason: 'rejected', codes }
  } catch {
    return { ok: false, reason: 'network_error' }
  } finally {
    clearTimeout(timer)
  }
}

// ---------------------------------------------------------------------------
// Short-lived signed proof: `<guestId>.<expiresAtSec>.<base64url(HMAC-SHA256)>`
// ---------------------------------------------------------------------------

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

const proofHmacKey = (secret: string) =>
  crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ])

export async function signGuestProof(
  guestId: string,
  secret: string,
  options: { nowMs?: number; ttlSeconds?: number } = {}
): Promise<{ token: string; expiresAtMs: number }> {
  const nowMs = options.nowMs ?? Date.now()
  const ttlSeconds = options.ttlSeconds ?? GUEST_PROOF_TTL_SECONDS
  const expiresAtSec = Math.floor(nowMs / 1000) + ttlSeconds
  const payload = `turnstile-proof:${guestId}:${expiresAtSec}`
  const sig = await crypto.subtle.sign('HMAC', await proofHmacKey(secret), encoder.encode(payload))
  return {
    token: `${guestId}.${expiresAtSec}.${base64UrlEncode(sig)}`,
    expiresAtMs: expiresAtSec * 1000,
  }
}

export async function verifyGuestProof(
  cookieValue: string | null | undefined,
  expectedGuestId: string,
  secret: string,
  nowMs: number = Date.now()
): Promise<boolean> {
  if (!cookieValue || !expectedGuestId || !secret) return false
  const parts = cookieValue.split('.')
  if (parts.length !== 3) return false
  const [guestId, expiresStr, sig] = parts
  if (!guestId || !expiresStr || !sig) return false
  if (guestId !== expectedGuestId) return false
  if (!/^\d{9,12}$/.test(expiresStr)) return false

  const expiresAtSec = Number.parseInt(expiresStr, 10)
  if (!Number.isFinite(expiresAtSec) || expiresAtSec * 1000 <= nowMs) return false

  const sigBytes = base64UrlDecode(sig)
  if (!sigBytes) return false

  const payload = `turnstile-proof:${guestId}:${expiresAtSec}`
  return crypto.subtle.verify('HMAC', await proofHmacKey(secret), sigBytes, encoder.encode(payload))
}
