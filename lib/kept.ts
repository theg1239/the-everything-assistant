export async function kept<T>(
  name: string,
  key: string,
  load: () => Promise<{ data: T; ttl: number } | null>
): Promise<T | null> {
  let cache: Cache | undefined
  if (typeof caches !== 'undefined') {
    try {
      cache = await caches.open(name)
      const hit = await cache.match(key)
      if (hit) return await hit.json()
    } catch {
      console.warn('cache read failed', name)
    }
  }
  const loaded = await load()
  if (!loaded) return null
  if (cache && loaded.ttl > 0) {
    try {
      await cache.put(
        key,
        Response.json(loaded.data, {
          headers: { 'Cache-Control': `public, max-age=${loaded.ttl}` },
        })
      )
    } catch {
      console.warn('cache write failed', name)
    }
  }
  return loaded.data
}
