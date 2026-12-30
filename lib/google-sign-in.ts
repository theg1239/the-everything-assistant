import { getCsrfToken, signIn } from 'next-auth/react'
import { isRecord } from '@/lib/json'

let token: Promise<string | undefined> | undefined

/** Fetches what the sign-in request needs, so the click goes straight to Google. */
export function warmGoogleSignIn() {
  token ??= getCsrfToken().catch(() => undefined)
}

/** Leaves for Google. Resolves with an error code only when it could not. */
export async function signInWithGoogle(callbackUrl: string): Promise<string | undefined> {
  warmGoogleSignIn()
  const csrfToken = await token
  token = undefined
  if (csrfToken) {
    const response = await fetch('/api/auth/signin/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrfToken, callbackUrl, json: 'true' }),
    })
    const data: unknown = await response.json().catch(() => null)
    const url = isRecord(data) && typeof data.url === 'string' ? data.url : undefined
    if (response.ok && url) {
      const error = new URL(url, location.href).searchParams.get('error')
      if (error) return error
      // An expired token comes back as our own sign-in page.
      if (new URL(url, location.href).origin !== location.origin) {
        location.assign(url)
        return undefined
      }
    }
  }
  const result = await signIn('google', { callbackUrl })
  return result?.error ?? undefined
}
