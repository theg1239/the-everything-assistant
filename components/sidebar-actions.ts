'use server'

import * as z from 'zod'
import { runAction, type Result } from '@/lib/action'
import { prisma } from '@/lib/prisma'

const change = z.union([
  z.object({ title: z.string().trim().min(1).max(200) }),
  z.object({ archived: z.literal(true) }),
])
const schema = z.object({ id: z.string().min(1).max(160), change })

export async function updateHistory(input: z.input<typeof schema>): Promise<Result<null>> {
  return runAction({ role: 'user', schema, limit: null }, input, async (actor, { id, change }) => {
    const result = await prisma.chat.updateMany({
      where: { id, userId: actor.id, archived: false },
      data: change,
    })
    return result.count ? { ok: true, data: null } : { ok: false, code: 'not_found' }
  })
}
