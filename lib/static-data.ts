import { requestResource } from './request-resource'
export { fetchAsset } from '@/lib/runtime'

// Reuse parsed data across the isolate, but only share in-flight I/O inside one Worker request.
export function memoizeAsync<T>(load: () => Promise<T>): () => Promise<T> {
  let resolved: { value: T } | undefined
  const state = requestResource<{ pending?: Promise<T> }>(() => ({}))
  return async () => {
    if (resolved) return resolved.value
    const request = state()
    try {
      const value = await (request.pending ??= load())
      resolved = { value }
      return value
    } finally {
      delete request.pending
    }
  }
}

/** `memoizeAsync` per key (e.g. one FFCS dataset per school). */
export function memoizeAsyncByKey<K, T>(load: (key: K) => Promise<T>): (key: K) => Promise<T> {
  const memos = new Map<K, () => Promise<T>>()
  return key => {
    let memo = memos.get(key)
    if (!memo) {
      memo = memoizeAsync(() => load(key))
      memos.set(key, memo)
    }
    return memo()
  }
}
