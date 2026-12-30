import { createHmac, timingSafeEqual } from 'node:crypto'

export const GUEST_PROOF_TTL_SECONDS = 30 * 60

export function createGuestId() {
  return crypto.randomUUID().replace(/-/g, '')
}

function sign(payload: string, secret: string) {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

function matches(value: string, expected: string) {
  const bytes = Buffer.from(value)
  return bytes.length === expected.length && timingSafeEqual(bytes, Buffer.from(expected))
}

export function signGuestId(id: string, secret: string) {
  return `${id}.${sign('guest:' + id, secret)}`
}

export function verifyGuestCookie(value: string | undefined, secret: string) {
  const id = value?.split('.')[0]
  if (!value || !id || !/^[A-Za-z0-9_-]{16,64}$/.test(id)) return null
  return matches(value, signGuestId(id, secret)) ? id : null
}

export function signGuestProof(id: string, secret: string, now = Date.now()) {
  const expiry = Math.floor(now / 1000) + GUEST_PROOF_TTL_SECONDS
  return `${id}.${expiry}.${sign('turnstile-proof:' + id + ':' + expiry, secret)}`
}

export function verifyGuestProof(
  value: string | undefined,
  id: string,
  secret: string,
  now = Date.now()
) {
  if (!value) return false
  const expiry = value.split('.')[1]
  if (!(Number(expiry) * 1000 > now)) return false
  return matches(value, `${id}.${expiry}.${sign('turnstile-proof:' + id + ':' + expiry, secret)}`)
}
