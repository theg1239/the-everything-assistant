import { isRecord } from './json'

export async function verifyTurnstileToken(
  secret: string,
  token: string | null,
  ip: string | null
) {
  if (!token || token.length > 2048) return false
  const body = new URLSearchParams({ secret, response: token })
  if (ip) body.set('remoteip', ip)
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(5000),
  })
  const result: unknown = await response.json()
  return response.ok && isRecord(result) && result.success === true
}
