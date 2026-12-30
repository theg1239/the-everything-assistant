'use server'

import * as z from 'zod'
import { runAction, type Result } from '@/lib/action'
import { deliverBriefing } from '@/lib/hub/briefing-email'

export async function sendBriefing(input: Record<string, never>): Promise<Result<null>> {
  return runAction(
    { role: 'user', schema: z.strictObject({}), limit: null },
    input,
    async actor => {
      const result = await deliverBriefing(actor)
      if (result === 'sent') return { ok: true, data: null }
      return { ok: false, code: result === 'user_limit' ? 'limited' : result }
    }
  )
}
