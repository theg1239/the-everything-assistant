export { cache as cacheRequest } from 'react'

// The Worker build substitutes worker/runtime.ts in the RSC environment.
const processScope: { cleanup?: Array<() => Promise<void>> } = {}

export function resourceOwner() {
  return processScope
}

export function databaseUrl(name: 'app' | 'vector' | 'papers') {
  if (name === 'papers') return process.env.PAPERS_DATABASE_URL
  return name === 'app' ? process.env.DATABASE_URL : process.env.DATABASE_URL2
}

export function fetchAsset(path: string) {
  const base =
    typeof window === 'undefined' ? process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000' : ''
  return fetch(`${base}${path}`)
}

export async function allowPublicLookup(_kind: string, _headers: Headers) {
  return true
}

export function emailBinding(): import('./email/send').EmailBinding | null {
  return null
}
