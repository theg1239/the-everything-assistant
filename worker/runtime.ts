import { env } from 'cloudflare:workers'
import { lifetime } from './lifetime'

// The Worker lifetime extends through the final streamed chunk, past vinext's header scope.
export { requestResource as cacheRequest } from '../lib/request-resource'

export function resourceOwner() {
  const request = lifetime.getStore()
  if (!request) throw new Error('Worker I/O requires an active request')
  return request
}

export function databaseUrl(name: 'app' | 'vector' | 'papers') {
  if (name === 'papers') return env.PAPERS_HYPERDRIVE.connectionString
  return (name === 'app' ? env.HYPERDRIVE : env.VECTOR_HYPERDRIVE).connectionString
}

export function fetchAsset(path: string) {
  return env.ASSETS.fetch(new URL(path, 'https://assets.local').href)
}

export async function allowPublicLookup(kind: string, headers: Headers) {
  const ip = headers.get('cf-connecting-ip') ?? 'unknown'
  const { success } = await env.PUBLIC_LOOKUPS.limit({ key: `${kind}:${ip}` })
  return success
}

export function emailBinding(): import('../lib/email/send').EmailBinding | null {
  return env.EMAIL ?? null
}
