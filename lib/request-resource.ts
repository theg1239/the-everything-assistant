import { resourceOwner } from '@/lib/runtime'

// Worker sockets and pending I/O belong to their creating request. Node can reuse the process pool.
export function requestResource<T>(create: () => T): () => T {
  const resources = new WeakMap<object, T>()
  return () => {
    const owner = resourceOwner()
    const existing = resources.get(owner)
    if (existing !== undefined) return existing
    const value = create()
    resources.set(owner, value)
    return value
  }
}
