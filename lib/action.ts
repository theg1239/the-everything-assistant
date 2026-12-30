import type * as z from 'zod'
import { auth } from '@/lib/auth'

type Role = 'user' | 'admin'
type Actor = { id: string; email: string | null }
type Failure =
  | {
      ok: false
      code:
        | 'unauthorized'
        | 'forbidden'
        | 'invalid'
        | 'not_found'
        | 'conflict'
        | 'unavailable'
        | 'internal'
        | 'step_up_required'
    }
  | { ok: false; code: 'limited'; resetTime?: number }

export type Result<T> = { ok: true; data: T } | Failure

type GetSession = () => Promise<{ user?: { id?: string; email?: string | null } } | null>

/** Fail-closed: with no admin email configured, nobody is an admin. */
export async function actorFor(role: Role, getSession: GetSession = auth): Promise<Result<Actor>> {
  const admin = process.env.RATE_LIMIT_ADMIN_EMAIL?.trim()
  if (role === 'admin' && !admin) return { ok: false, code: 'unavailable' }
  const user = (await getSession())?.user
  if (!user?.id) return { ok: false, code: 'unauthorized' }
  if (role === 'admin' && user.email !== admin) return { ok: false, code: 'forbidden' }
  return { ok: true, data: { id: user.id, email: user.email ?? null } }
}

/**
 * Runs a Server Action body after checking the session, the input and the quota, in that order.
 * Server Actions are public endpoints, so callers must scope every query to `actor.id`.
 */
export async function runAction<S extends z.ZodType, T>(
  spec: {
    role: Role
    schema: S
    limit: ((userId: string) => Promise<Failure | null>) | null
    getSession?: GetSession
  },
  input: unknown,
  run: (actor: Actor, input: z.output<S>) => Promise<Result<T>>
): Promise<Result<T>> {
  try {
    const actor = await actorFor(spec.role, spec.getSession)
    if (!actor.ok) return actor
    const parsed = spec.schema.safeParse(input)
    if (!parsed.success) return { ok: false, code: 'invalid' }
    const denied = await spec.limit?.(actor.data.id)
    if (denied) return denied
    return await run(actor.data, parsed.data)
  } catch (error) {
    console.error('Server action failed:', error)
    return { ok: false, code: 'internal' }
  }
}
