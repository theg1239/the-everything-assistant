import { z } from 'zod'
import { actorFor } from '@/lib/action'
import { campusStream } from '@/lib/campus/stream'
import { CAMPUS_PARTS } from '@/lib/campus/types'
import { enforceUserRateLimit, UserRateLimitError } from '@/lib/user-rate-limiter'

const input = z.strictObject({
  parts: z.array(z.enum(CAMPUS_PARTS)).min(1).max(CAMPUS_PARTS.length).optional(),
  force: z.boolean().optional(),
})

export async function POST(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  if (
    (site && site !== 'same-origin') ||
    request.headers.get('origin') !== new URL(request.url).origin
  ) {
    return new Response(null, { status: 403 })
  }
  const actor = await actorFor('user')
  if (!actor.ok) return new Response(null, { status: 401 })
  const options = input.safeParse(request.body ? await request.json().catch(() => null) : {})
  if (!options.success) return new Response(null, { status: 400 })
  const userId = actor.data.id
  try {
    await enforceUserRateLimit(userId)
  } catch (error) {
    return new Response(null, { status: error instanceof UserRateLimitError ? 429 : 503 })
  }

  return campusStream(userId, options.data)
}
