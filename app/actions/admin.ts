'use server'

import * as z from 'zod'
import { runAction, type Result } from '@/lib/action'
import { userRateLimiter } from '@/lib/user-rate-limiter'

export async function resetUserLimits(userId: string): Promise<Result<null>> {
  return runAction(
    { role: 'admin', schema: z.string().trim().min(1).max(128), limit: null },
    userId,
    async (_, id) => {
      await (await userRateLimiter()).resetUserLimits(id)
      return { ok: true, data: null }
    }
  )
}
