'use server'

import * as z from 'zod'
import { runAction, type Result } from '@/lib/action'
import { saveVote } from '@/lib/db'

const voteSchema = z.object({
  chatId: z.string().min(1).max(128),
  messageId: z.string().min(1).max(128),
  isUpvoted: z.boolean(),
})

export async function vote(input: z.input<typeof voteSchema>): Promise<Result<null>> {
  return runAction({ role: 'user', schema: voteSchema, limit: null }, input, async (user, value) =>
    (await saveVote({ ...value, userId: user.id }))
      ? { ok: true, data: null }
      : { ok: false, code: 'not_found' }
  )
}
