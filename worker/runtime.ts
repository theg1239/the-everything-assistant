import { env } from 'cloudflare:workers'
import { lifetime } from './lifetime'

export function resourceOwner() {
  const request = lifetime.getStore()
  if (!request) throw new Error('Worker I/O requires an active request')
  return request
}

export function databaseUrl(name: 'app' | 'vector') {
  return (name === 'app' ? env.HYPERDRIVE : env.VECTOR_HYPERDRIVE).connectionString
}

export function fetchAsset(path: string) {
  return env.ASSETS.fetch(new URL(path, 'https://assets.local').href)
}
