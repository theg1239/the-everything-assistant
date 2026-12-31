import { kept } from '@/lib/kept'
import { allowPublicLookup } from '@/lib/runtime'

export async function publicLookup<T extends { data: unknown; ttl: number }>(
  req: Request,
  kind: 'papers' | 'lyrics',
  fields: string[],
  load: () => Promise<T>
): Promise<T['data'] | null> {
  const key = new URL('/_lookup/' + kind, req.url)
  key.searchParams.set('v1', JSON.stringify(fields))
  return kept<T['data']>('public-lookups', key.href, async () =>
    (await allowPublicLookup(kind, req.headers)) ? load() : null
  )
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
