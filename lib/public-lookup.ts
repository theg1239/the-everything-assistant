import { allowPublicLookup } from '@/lib/runtime'

export async function publicLookup<T extends { data: unknown; ttl: number }>(
  req: Request,
  kind: 'papers' | 'lyrics',
  fields: string[],
  load: () => Promise<T>
): Promise<T['data'] | null> {
  // The Worker makes the outer HTTP response private. Cache only the public data.
  const key = new URL('/_lookup/' + kind, req.url)
  key.searchParams.set('v1', JSON.stringify(fields))
  let cache: Cache | undefined
  if (typeof caches !== 'undefined') {
    try {
      cache = await caches.open('public-lookups')
      const hit = await cache.match(key.href)
      if (hit) return await hit.json()
    } catch {
      console.warn('Public lookup cache read failed', kind)
    }
  }

  if (!(await allowPublicLookup(kind, req.headers))) return null
  const { data, ttl } = await load()
  if (cache && ttl > 0) {
    try {
      await cache.put(
        key.href,
        Response.json(data, { headers: { 'Cache-Control': `public, max-age=${ttl}` } })
      )
    } catch {
      console.warn('Public lookup cache write failed', kind)
    }
  }
  return data
}

export function tooManyLookups() {
  return Response.json(
    { success: false, error: 'rate_limited' },
    {
      status: 429,
      headers: { 'Retry-After': '60' },
    }
  )
}
