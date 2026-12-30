import { linkVtop, unlinkVtop } from '@/app/actions/vtop'
import type { Result } from '@/lib/action'
import { useEffect, useSyncExternalStore } from 'react'
import {
  LEGACY_VTOP_COOKIES,
  vtopCredentialStatusSchema,
  type VTOPCredentialStatus,
} from './vtop-credential-schema'

const ENDPOINT = '/api/user/vtop-credentials'
const LEGACY_STORAGE_KEYS = [
  ['localStorage', 'vtop_credentials'],
  ['sessionStorage', 'vtop_session_key'],
] as const

export class VTOPCredentialsRequestError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
    this.name = 'VTOPCredentialsRequestError'
  }
}

let status: VTOPCredentialStatus | null = null
let inflight: Promise<VTOPCredentialStatus> | null = null
const listeners = new Set<() => void>()

function setStatus(next: VTOPCredentialStatus) {
  status = next.linked ? { linked: true, username: next.username } : { linked: false }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const UNKNOWN: null = null
const getSnapshot = () => status
const getServerSnapshot = () => UNKNOWN

export function hasLegacyVTOPCookies(): boolean {
  if (typeof document === 'undefined') return false
  const jar = `; ${document.cookie}`
  return LEGACY_VTOP_COOKIES.some(name => jar.includes(`; ${name}=`))
}

export function clearLegacyVTOPClientState(): void {
  if (typeof document === 'undefined') return
  const secure = window.location.protocol === 'https:' ? ';secure' : ''
  for (const name of LEGACY_VTOP_COOKIES) {
    document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;samesite=strict${secure}`
  }
  for (const [area, key] of LEGACY_STORAGE_KEYS) {
    try {
      window[area].removeItem(key)
    } catch {}
  }
}

async function request(): Promise<VTOPCredentialStatus> {
  let response: Response
  try {
    response = await fetch(ENDPOINT, {
      credentials: 'same-origin',
      cache: 'no-store',
    })
  } catch {
    throw new VTOPCredentialsRequestError('Network error. Check your connection and try again.', 0)
  }
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message =
      body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
        ? body.error
        : 'Something went wrong. Please try again.'
    throw new VTOPCredentialsRequestError(
      response.status === 401 ? 'Sign in to link your VTOP account.' : message,
      response.status
    )
  }
  const parsed = vtopCredentialStatusSchema.safeParse(body)
  if (!parsed.success) {
    throw new VTOPCredentialsRequestError('Unexpected response from the server.', response.status)
  }
  setStatus(parsed.data)
  return parsed.data
}

export function refreshVTOPCredentialStatus(): Promise<VTOPCredentialStatus> {
  inflight ??= request().finally(() => {
    inflight = null
  })
  return inflight
}

function applyChange(result: Result<VTOPCredentialStatus>) {
  if (!result.ok) {
    if (result.code === 'limited')
      throw new VTOPCredentialsRequestError('Too many attempts. Please try again later.', 429)
    if (result.code === 'unauthorized')
      throw new VTOPCredentialsRequestError('Sign in to manage your VTOP account.', 401)
    throw new VTOPCredentialsRequestError(
      'Unable to update VTOP credentials. Please try again.',
      503
    )
  }
  clearLegacyVTOPClientState()
  setStatus(result.data)
  return result.data
}

export async function linkVTOPCredentials(username: string, password: string) {
  await inflight?.catch(() => undefined)
  return applyChange(await linkVtop({ username, password }))
}

export async function unlinkVTOPCredentials(): Promise<void> {
  await inflight?.catch(() => undefined)
  applyChange(await unlinkVtop())
}

export function getCachedVTOPCredentialStatus(): VTOPCredentialStatus | null {
  return status
}

export function useVTOPCredentialStatus(enabled = true): VTOPCredentialStatus | null {
  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  useEffect(() => {
    if (!enabled || status !== null) return
    refreshVTOPCredentialStatus().catch(() => undefined)
  }, [enabled])
  return current
}

export function useVTOPCredentialBootstrap(enabled = true): void {
  useEffect(() => {
    if (!enabled) return
    const hadLegacy = hasLegacyVTOPCookies()
    if (status !== null && !hadLegacy) return
    refreshVTOPCredentialStatus().then(
      () => {
        if (hadLegacy) clearLegacyVTOPClientState()
      },
      (error: unknown) => {
        if (hadLegacy && error instanceof VTOPCredentialsRequestError && error.status === 401) {
          clearLegacyVTOPClientState()
        }
      }
    )
  }, [enabled])
}
