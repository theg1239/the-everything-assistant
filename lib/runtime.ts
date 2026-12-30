// The Worker build substitutes worker/runtime.ts in the RSC environment.
export function resourceOwner(): object {
  return globalThis
}

export function fetchAsset(path: string) {
  const base =
    typeof window === 'undefined' ? process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000' : ''
  return fetch(`${base}${path}`)
}
