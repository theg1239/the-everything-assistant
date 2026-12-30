import { env } from 'cloudflare:workers'
import { getRequestExecutionContext } from 'vinext/shims/request-context'

export function resourceOwner(): object {
  const ctx = getRequestExecutionContext()
  if (!ctx) throw new Error('Worker I/O requires an active request')
  return ctx
}

export function fetchAsset(path: string) {
  return env.ASSETS.fetch(new URL(path, 'https://assets.local').href)
}
