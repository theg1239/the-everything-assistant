import { isRecord } from '@/lib/json'

export const SIGN_IN_COOKIE = 'tea-sign-in'

const CODE_LASTS = 10 * 60

export type SignInRequest = { email: string; at: number }

export function readSignInRequest(value: string | undefined): SignInRequest | null {
  try {
    const saved: unknown = JSON.parse(value ?? 'null')
    if (!isRecord(saved)) return null
    const { email, at } = saved
    if (typeof email !== 'string' || typeof at !== 'number') return null
    return Date.now() - at < CODE_LASTS * 1000 ? { email, at } : null
  } catch {
    return null
  }
}

export function signInCookie(request: SignInRequest | null) {
  const value = request ? encodeURIComponent(JSON.stringify(request)) : ''
  return `${SIGN_IN_COOKIE}=${value};path=/login;max-age=${request ? CODE_LASTS : 0};samesite=strict`
}
